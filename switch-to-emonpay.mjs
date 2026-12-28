// Run once from the project root: node switch-to-emonpay.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' });
if (git('status', '--porcelain', '--untracked-files=no').trim()) throw new Error('Commit your changes first.');
if (existsSync('functions/api/emonpay')) throw new Error('Already switched.');

const rename = (s) => s
  .replaceAll('pay.moynapay.cv', 'pay.emonpay.xyz')
  .replaceAll('MoynaPay', 'EmonPay').replaceAll('moynaPay', 'emonPay')
  .replaceAll('Moynapay', 'Emonpay').replaceAll('moynapay', 'emonpay')
  .replaceAll('MOYNAPAY', 'EMONPAY').replaceAll('moynaPayload', 'emonPayload');

function edit(file, from, to) {
  const s = readFileSync(file, 'utf8');
  if (!from.test(s)) throw new Error(`Expected code not found in ${file}: ${from}. Run: git reset --hard`);
  writeFileSync(file, s.replace(from, to));
}

for (const file of git('ls-files').split('\n').filter(Boolean)) {
  if (file === 'firestore.rules' || /lock|\.(png|jpe?g|webp|ico|mp4|woff2?)$/i.test(file)) continue;
  const before = readFileSync(file, 'utf8');
  const after = rename(before);
  const target = rename(file);
  if (after !== before) writeFileSync(file, after);
  if (target !== file) {
    mkdirSync(dirname(target), { recursive: true });
    git('mv', file, target);
  }
}

// Require the gateway to echo our order reference before marking anything paid
edit('functions/api/_lib/emonpayLogic.js', /expectedOrderId && parsed\.orderId && parsed/, 'expectedOrderId && parsed');
// Log response field names (no values) to diagnose verification failures
edit('functions/api/_lib/fulfillment.js', /( +)return \{(\r?\n +ok: res\.ok,)/,
  "$1console.log('[emonpay/verify] fields:', Object.keys(raw?.data || raw || {}).join(','));\n$1return {$2");

// Checkout stays OFF until you enable it in Admin
edit('functions/api/emonpay/create.js', /emonpayEnabled === false/, 'emonpayEnabled !== true');
edit('src/components/CheckoutView.tsx', /emonpayEnabled !== false/, 'emonpayEnabled === true');
edit('src/components/admin/AdminPaymentGatewaySection.tsx', /emonpayEnabled !== false/g, 'emonpayEnabled === true');
edit('src/services/realtimeCmsService.ts', /emonpayEnabled !== false/, 'emonpayEnabled === true');
edit('src/utils/adminLogic.ts', /emonpayEnabled: true,/, 'emonpayEnabled: false,');
edit('src/utils/adminLogic.ts', /(pg\.emonpayEnabled : )true/, '$1false');

// Keep old MoynaPay orders readable
edit('src/types/store.ts', /\| 'emonpay'/, "| 'emonpay'\n  | 'moynapay'");
edit('src/utils/checkoutLogic.ts', /case 'emonpay':/, "case 'moynapay':\n      return 'MoynaPay (Auto)';\n    case 'emonpay':");
edit('src/components/admin/AdminOrdersSection.tsx', /( +)\{ id: 'emonpay'.*/, "$&\n$1{ id: 'moynapay', label: 'MoynaPay (Old)' },");

edit('firestore.rules', /data\.paymentMethod == 'moynapay'/, "data.paymentMethod == 'moynapay' || data.paymentMethod == 'emonpay'");
edit('firestore.rules', /( +)&& incoming\(\)\.paymentMethod != 'moynapay'/, "$&\n$1&& incoming().paymentMethod != 'emonpay'");
edit('firestore.rules', /( +)&& incoming\(\)\.method != 'moynapay'/, "$&\n$1&& incoming().method != 'emonpay'");
edit('firestore.rules', /\(MoynaPay\)/, '(EmonPay)');

console.log('Done. Now run: npm run build');