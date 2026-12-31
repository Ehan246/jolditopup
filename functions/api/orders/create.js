import { createFirebaseClients, verifyFirebaseIdToken } from '../_lib/firebase.js';
import {
  MAX_ORDER_AMOUNT_BDT,
  WALLET_BALANCE_CAP_BDT,
  allocateDiscountAcrossLines,
  generateDocId,
  generateOrderNumber,
  jsonResponse,
  maskCustomerName,
  resolveRealCustomerName,
  resolveServerPackageCatalog,
  sanitizeText,
  validateAndPriceCartItems,
  validateOrderQuantitiesStrict,
  validateSubmittedItemPrices,
  validateSubmittedOrderTotals,
} from '../_lib/emonpayLogic.js';
import { reserveCouponInTransaction } from '../_lib/couponReservation.js';
import {
  REDACTED_CART_PLACEHOLDER,
  encryptSensitiveOrderDetails,
  hasSensitiveOrderDetails,
} from '../_lib/orderCrypto.js';
import {
  activeManualMethodIds,
  maintenanceError,
  trxIdUsedBefore,
  trxKey,
} from '../_lib/orderGuards.js';

const PAYMENT_METHOD_RE = /^[a-zA-Z0-9_-]{2,64}$/;
const DUPLICATE_TRX_ERROR =
  'This transaction ID has already been used. Check your TrxID or contact support.';

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const fb = createFirebaseClients(env);

    // 1. Authenticate caller via Firebase ID Token
    let authUser;
    try {
      authUser = await verifyFirebaseIdToken(
        request.headers.get('Authorization'),
        fb.config.projectId
      );
    } catch (authErr) {
      return jsonResponse(
        { error: authErr instanceof Error ? authErr.message : 'Unauthorized request.' },
        401
      );
    }

    const closed = await maintenanceError(fb, authUser);
    if (closed) return jsonResponse({ error: closed }, 503);

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }

    // 2. Validate payment method and manual payment proof
    const paymentMethod = sanitizeText(body.paymentMethod || '', 64);
    if (!PAYMENT_METHOD_RE.test(paymentMethod)) {
      return jsonResponse({ error: 'Please select a valid payment method.' }, 400);
    }
    if (paymentMethod === 'emonpay' || paymentMethod === 'moynapay') {
      return jsonResponse(
        { error: 'Automated gateway orders must be initialized via /api/emonpay/create.' },
        400
      );
    }

    const senderNumber =
      paymentMethod === 'wallet' ? '' : sanitizeText(body.senderNumber || '', 32);
    const trxId = paymentMethod === 'wallet' ? '' : sanitizeText(body.trxId || '', 40);

    if (paymentMethod !== 'wallet') {
      if (senderNumber.length < 4) {
        return jsonResponse({ error: 'Please enter a valid sender account number.' }, 400);
      }
      if (trxId.length < 4) {
        return jsonResponse({ error: 'Please enter a valid transaction ID (TrxID).' }, 400);
      }
    }

    if (paymentMethod !== 'wallet') {
      const methods = activeManualMethodIds(await fb.rtdbGet('settings/paymentGateways'));
      if (!methods.has(paymentMethod)) {
        return jsonResponse({ error: 'This payment method is not available.' }, 400);
      }
      if (trxKey(trxId).length < 4) {
        return jsonResponse({ error: 'Please enter a valid transaction ID (TrxID).' }, 400);
      }
      if (await trxIdUsedBefore(fb, trxId)) {
        return jsonResponse({ error: DUPLICATE_TRX_ERROR }, 409);
      }
    }

    // 3. Load user profile (ban check), general settings, and catalog authoritatively
    const [userSnap, generalSettings, rtdbGames] = await Promise.all([
      fb.fsGetDoc('users', authUser.uid),
      fb.rtdbGet('settings/general').catch((err) => {
        console.error('[create] read settings/general failed:', err.message);
        return null;
      }),
      fb.rtdbGet('games').catch((err) => {
        console.error('[create] read games failed:', err.message);
        return null;
      }),
    ]);

    if (userSnap.exists && userSnap.data?.isBanned === true) {
      return jsonResponse(
        { error: 'Your account has been suspended. Please contact support.' },
        403
      );
    }

    // 4. Resolve customer & billing info
    const billing = body.billing && typeof body.billing === 'object' ? body.billing : {};
    const customerName = sanitizeText(
      resolveRealCustomerName(
        body.customerName || billing.name,
        userSnap.data?.displayName,
        authUser.name
      ),
      80
    );
    const userEmail = sanitizeText(
      userSnap.data?.email || authUser.email || billing.email || '',
      120
    );
    const billingEmail = sanitizeText(billing.email || '', 120);
    const billingPhone = sanitizeText(billing.phone || '', 20);
    const billingAddress = sanitizeText(billing.address || '', 300);

    // 5. Re-price cart items authoritatively on server (never trust client prices/discounts)
    const qtyCheck = validateOrderQuantitiesStrict(body.items);
    if (!qtyCheck.valid) {
      return jsonResponse({ error: qtyCheck.error }, 400);
    }

    const catalogMap = resolveServerPackageCatalog(rtdbGames);
    if (Object.keys(catalogMap).length === 0) {
      return jsonResponse(
        { error: 'Prices are temporarily unavailable. Please try again shortly.' },
        503
      );
    }
    const priced = validateAndPriceCartItems(body.items, catalogMap);
    if (!priced.valid) {
      return jsonResponse({ error: priced.error }, 400);
    }

    const itemPriceCheck = validateSubmittedItemPrices(body.items, priced.pricedLines);
    if (!itemPriceCheck.valid) {
      console.warn('[orders/create] Rejected tampered item price:', {
        userId: authUser.uid,
        error: itemPriceCheck.error,
      });
      return jsonResponse({ error: itemPriceCheck.error }, 400);
    }

    const minOrderBdt = Math.max(1, Number(generalSettings?.minOrderAmountBdt ?? 10));
    const rawMaxOrder = Number(generalSettings?.maxOrderAmountBdt);
    const maxOrderBdt =
      Number.isFinite(rawMaxOrder) && rawMaxOrder > 0
        ? Math.min(MAX_ORDER_AMOUNT_BDT, Math.floor(rawMaxOrder))
        : MAX_ORDER_AMOUNT_BDT;

    if (!Number.isFinite(priced.subtotalBdt) || priced.subtotalBdt < 1) {
      return jsonResponse({ error: 'Order subtotal must be greater than ৳0.' }, 400);
    }
    if (priced.subtotalBdt < minOrderBdt) {
      return jsonResponse({ error: `Minimum order amount is ৳${minOrderBdt}.` }, 400);
    }
    if (priced.subtotalBdt > maxOrderBdt) {
      return jsonResponse(
        { error: `Maximum order amount is ৳${maxOrderBdt.toLocaleString('en-US')}.` },
        400
      );
    }

    // 6. Encrypt sensitive orderDetails before opening the Firestore transaction
    const base64EncryptionKey = String(env?.ORDER_FIELD_ENCRYPTION_KEY || '').trim();
    const preparedLineDetails = [];
    for (const line of priced.pricedLines) {
      if (line.orderDetails && typeof line.orderDetails === 'object') {
        const hasRedacted = Object.values(line.orderDetails).some(
          (val) => String(val ?? '').trim() === REDACTED_CART_PLACEHOLDER
        );
        if (hasRedacted) {
          return jsonResponse(
            {
              error:
                'One or more account password fields need to be re-entered before completing checkout.',
            },
            400
          );
        }
        if (hasSensitiveOrderDetails(line.orderDetails)) {
          if (!base64EncryptionKey) {
            return jsonResponse(
              {
                error:
                  'Server encryption key is not configured. Please contact support before submitting account password fields.',
              },
              503
            );
          }
          try {
            const encrypted = await encryptSensitiveOrderDetails({
              orderDetails: line.orderDetails,
              base64Key: base64EncryptionKey,
            });
            if (encrypted.encryptedPayload && encrypted.encryptedPayload.length > 7800) {
              return jsonResponse(
                { error: 'Submitted credential details exceed the maximum supported size.' },
                400
              );
            }
            preparedLineDetails.push({
              orderDetails: encrypted.maskedDetails,
              orderDetailsEncrypted: encrypted.encryptedPayload,
            });
          } catch (encErr) {
            console.error('[orders/create] encryption error:', {
              message: encErr instanceof Error ? encErr.message : String(encErr),
            });
            return jsonResponse(
              { error: 'Unable to securely encrypt submitted account credentials.' },
              503
            );
          }
          continue;
        }
      }
      preparedLineDetails.push({
        orderDetails: line.orderDetails || null,
        orderDetailsEncrypted: null,
      });
    }

    // 7. Atomically reserve coupon + deduct wallet (if wallet) + create orders/recentFeed + clear cart
    const requestedCouponCode = sanitizeText(body.couponCode, 32).toUpperCase();
    const baseSeed = Date.now() + Math.floor(Math.random() * 1000);
    const preparedMeta = priced.pricedLines.map((line, index) => {
      const orderId = generateDocId(`ord_${index}`);
      const feedId = `feed_${orderId}`;
      const orderNumber = generateOrderNumber(baseSeed + index * 37).slice(0, 32);
      const packageLabel = sanitizeText(
        line.quantity > 1 ? `${line.quantity}X ${line.packageLabel}` : line.packageLabel,
        100
      );
      return { orderId, feedId, orderNumber, packageLabel };
    });

    const primaryOrderId = preparedMeta[0].orderId;
    const primaryOrderNumber = preparedMeta[0].orderNumber;
    const customerAlias = maskCustomerName(customerName).slice(0, 40);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const txId = await fb.fsBeginTransaction();
      try {
        // Read wallet balance inside the transaction when paying with wallet
        const walletUserSnap =
          paymentMethod === 'wallet'
            ? await fb.fsGetDoc('users', authUser.uid, txId)
            : null;

        const trxDocId = paymentMethod === 'wallet' ? '' : trxKey(trxId);
        if (trxDocId && (await fb.fsGetDoc('trxIds', trxDocId, txId)).exists) {
          await fb.fsRollback(txId);
          return jsonResponse({ error: DUPLICATE_TRX_ERROR }, 409);
        }

        const reservation = await reserveCouponInTransaction({
          fb,
          txId,
          couponCode: requestedCouponCode,
          userId: authUser.uid,
          orderId: primaryOrderId,
          orderNumber: primaryOrderNumber,
          subtotalBdt: priced.subtotalBdt,
          usageStatus: 'confirmed',
        });

        if (!reservation.valid) {
          await fb.fsRollback(txId);
          return jsonResponse(
            { error: reservation.error || 'Coupon is no longer valid.' },
            reservation.statusCode || 400
          );
        }

        const linesWithDiscounts = allocateDiscountAcrossLines(
          priced.pricedLines,
          reservation.discountBdt
        );
        const totalPayableBdt = linesWithDiscounts.reduce(
          (sum, l) => sum + l.finalAmountBdt,
          0
        );
        const totalRecordedDiscountBdt = linesWithDiscounts.reduce(
          (sum, l) => sum + l.discountBdt,
          0
        );

        const totalsCheck = validateSubmittedOrderTotals(body, {
          subtotalBdt: priced.subtotalBdt,
          totalPayableBdt,
          totalDiscountBdt: totalRecordedDiscountBdt,
        });
        if (!totalsCheck.valid) {
          await fb.fsRollback(txId);
          console.warn('[orders/create] Rejected tampered order total/discount:', {
            userId: authUser.uid,
            error: totalsCheck.error,
          });
          return jsonResponse({ error: totalsCheck.error }, 400);
        }

        if (!Number.isFinite(totalPayableBdt) || totalPayableBdt < 1) {
          await fb.fsRollback(txId);
          return jsonResponse(
            { error: 'Payable order total must be at least ৳1.' },
            400
          );
        }
        if (totalPayableBdt > maxOrderBdt) {
          await fb.fsRollback(txId);
          return jsonResponse(
            { error: `Maximum order amount is ৳${maxOrderBdt.toLocaleString('en-US')}.` },
            400
          );
        }
        const hasInvalidLine = linesWithDiscounts.some(
          (l) => !Number.isFinite(l.finalAmountBdt) || l.finalAmountBdt < 0 || l.finalAmountBdt > MAX_ORDER_AMOUNT_BDT
        );
        if (hasInvalidLine) {
          await fb.fsRollback(txId);
          return jsonResponse({ error: 'Calculated line amount is out of valid bounds.' }, 400);
        }

        const writes = [];
        let newWalletBalance;

        if (paymentMethod === 'wallet') {
          if (!walletUserSnap || !walletUserSnap.exists) {
            await fb.fsRollback(txId);
            return jsonResponse(
              { error: 'User wallet profile not found. Please refresh and try again.' },
              400
            );
          }
          const currentBal = Number(walletUserSnap.data?.walletBalance ?? 0);
          if (
            !Number.isFinite(currentBal) ||
            currentBal < 0 ||
            currentBal > WALLET_BALANCE_CAP_BDT
          ) {
            await fb.fsRollback(txId);
            return jsonResponse(
              { error: 'Wallet balance state requires administrator review before placing orders.' },
              409
            );
          }
          if (currentBal < totalPayableBdt) {
            await fb.fsRollback(txId);
            return jsonResponse(
              {
                error: `Insufficient wallet balance (৳${currentBal} available, ৳${totalPayableBdt} required).`,
              },
              400
            );
          }
          newWalletBalance = Math.round((currentBal - totalPayableBdt) * 100) / 100;
          if (
            !Number.isFinite(newWalletBalance) ||
            newWalletBalance < 0 ||
            newWalletBalance > WALLET_BALANCE_CAP_BDT
          ) {
            await fb.fsRollback(txId);
            return jsonResponse(
              { error: 'Calculated wallet balance is invalid. Please contact support.' },
              409
            );
          }
          writes.push(
            fb.makePatchWrite(
              'users',
              authUser.uid,
              { walletBalance: newWalletBalance },
              ['updatedAt'],
              { exists: true }
            )
          );
        }

        if (reservation.writes.length > 0) {
          writes.push(...reservation.writes);
        }

        const createdAtMs = Date.now();
        const responseOrders = [];
        const responseFeedItems = [];

        for (let idx = 0; idx < linesWithDiscounts.length; idx += 1) {
          const line = linesWithDiscounts[idx];
          const meta = preparedMeta[idx];
          const secured = preparedLineDetails[idx] || {
            orderDetails: null,
            orderDetailsEncrypted: null,
          };

          const orderDoc = {
            orderNumber: meta.orderNumber,
            userId: authUser.uid,
            userEmail,
            customerName,
            productId: line.productId,
            productTitle: line.productTitle,
            packageId: line.packageId,
            packageLabel: meta.packageLabel,
            amountBdt: line.finalAmountBdt,
            playerUid: line.playerUid,
            zoneId: line.zoneId,
            paymentMethod,
            senderNumber,
            trxId,
            status: 'Pending',
            ...(secured.orderDetails ? { orderDetails: secured.orderDetails } : {}),
            ...(secured.orderDetailsEncrypted
              ? { orderDetailsEncrypted: secured.orderDetailsEncrypted }
              : {}),
            ...(reservation.couponCode && line.discountBdt > 0
              ? { couponCode: reservation.couponCode, discountBdt: line.discountBdt }
              : {}),
            ...(billingEmail ? { billingEmail } : {}),
            ...(billingPhone ? { billingPhone } : {}),
            ...(billingAddress ? { billingAddress } : {}),
          };

          writes.push(
            fb.makeSetWrite(
              'orders',
              meta.orderId,
              orderDoc,
              ['createdAt', 'updatedAt'],
              { exists: false }
            )
          );

          writes.push(
            fb.makeSetWrite(
              'recentFeed',
              meta.feedId,
              {
                userId: authUser.uid,
                orderId: meta.orderId,
                orderNumber: meta.orderNumber,
                customerAlias,
                productTitle: line.productTitle,
                packageLabel: meta.packageLabel,
                amountBdt: line.finalAmountBdt,
                status: 'Pending',
              },
              ['createdAt', 'updatedAt'],
              { exists: false }
            )
          );

          responseOrders.push({
            id: meta.orderId,
            orderNumber: meta.orderNumber,
            userId: authUser.uid,
            userEmail,
            customerName,
            productId: line.productId,
            productTitle: line.productTitle,
            packageId: line.packageId,
            packageLabel: meta.packageLabel,
            amountBdt: line.finalAmountBdt,
            playerUid: line.playerUid,
            zoneId: line.zoneId,
            ...(secured.orderDetails ? { orderDetails: secured.orderDetails } : {}),
            ...(reservation.couponCode && line.discountBdt > 0
              ? { couponCode: reservation.couponCode, discountBdt: line.discountBdt }
              : {}),
            ...(billingEmail ? { billingEmail } : {}),
            ...(billingPhone ? { billingPhone } : {}),
            ...(billingAddress ? { billingAddress } : {}),
            paymentMethod,
            senderNumber,
            trxId,
            status: 'Pending',
            createdAtMs,
          });

          responseFeedItems.push({
            id: meta.feedId,
            orderId: meta.orderId,
            orderNumber: meta.orderNumber,
            customerAlias,
            productTitle: line.productTitle,
            packageLabel: meta.packageLabel,
            amountBdt: line.finalAmountBdt,
            status: 'Pending',
            createdAtMs,
          });
        }

        writes.push(
          fb.makeSetWrite(
            'carts',
            authUser.uid,
            {
              userId: authUser.uid,
              items: [],
              couponCode: '',
            },
            ['updatedAt']
          )
        );

        if (trxDocId) {
          writes.push(
            fb.makeSetWrite(
              'trxIds',
              trxDocId,
              { userId: authUser.uid, orderId: primaryOrderId, paymentMethod },
              ['createdAt'],
              { exists: false }
            )
          );
        }

        await fb.fsCommit(writes, txId);

        return jsonResponse({
          ok: true,
          orders: responseOrders,
          feedItems: responseFeedItems,
          ...(typeof newWalletBalance === 'number' ? { newWalletBalance } : {}),
          totalPaidBdt: totalPayableBdt,
          couponCode: reservation.couponCode || '',
          totalDiscountBdt: totalRecordedDiscountBdt,
        });
      } catch (err) {
        await fb.fsRollback(txId);
        if (
          (err.code === 'ABORTED' || err.code === 'ALREADY_EXISTS' || err.status === 409) &&
          attempt < 2
        ) {
          continue;
        }
        throw err;
      }
    }

    return jsonResponse(
      { error: 'Unable to complete checkout due to high concurrency. Please try again.' },
      503
    );
  } catch (err) {
    console.error('[orders/create] error:', err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal server error creating order.' },
      500
    );
  }
}
