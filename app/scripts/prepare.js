// Writes capacitor.config.json. The app opens the live site, so updates to the site
// reach the app without a new APK. Set APP_URL (GitHub → Settings → Variables) to change it.
const fs = require('fs');
const url = (process.env.APP_URL || 'https://dreamrise-app.web.app').replace(/\/$/, '');
const host = url.replace(/^https?:\/\//, '');
const cfg = {
  appId: process.env.APP_ID || 'com.dreamrise.exam',
  appName: 'DreamRise',
  webDir: 'www',
  server: {
    url: url,
    cleartext: false,
    allowNavigation: [host, '*.googleapis.com', '*.gstatic.com', 'script.google.com', 'script.googleusercontent.com', 'drive.google.com', '*.googleusercontent.com']
  },
  android: { allowMixedContent: false, backgroundColor: '#0f1f3d' }
};
fs.writeFileSync(__dirname + '/../capacitor.config.json', JSON.stringify(cfg, null, 2));
console.log('capacitor.config.json →', url);
