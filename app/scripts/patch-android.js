// After `npx cap add android`: block screenshots / screen recording in the app (FLAG_SECURE)
// and keep the screen awake during an exam is left to the page. Safe to run more than once.
const fs = require('fs'), path = require('path');
function find(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) { const r = find(p); if (r) return r; }
    else if (f === 'MainActivity.java') return p;
  }
  return null;
}
const main = find(path.join(__dirname, '../android/app/src/main/java'));
if (!main) { console.error('MainActivity.java not found'); process.exit(1); }
let src = fs.readFileSync(main, 'utf8');
if (src.indexOf('FLAG_SECURE') < 0) {
  const pkg = (src.match(/^package\s+([\w.]+);/m) || [])[1];
  src = 'package ' + pkg + ';\n\n' +
    'import android.os.Bundle;\nimport android.view.WindowManager;\nimport com.getcapacitor.BridgeActivity;\n\n' +
    'public class MainActivity extends BridgeActivity {\n' +
    '    @Override\n    public void onCreate(Bundle savedInstanceState) {\n' +
    '        super.onCreate(savedInstanceState);\n' +
    '        // no screenshots or screen recording of exam questions\n' +
    '        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);\n' +
    '    }\n}\n';
  fs.writeFileSync(main, src);
  console.log('FLAG_SECURE added to', main);
}
