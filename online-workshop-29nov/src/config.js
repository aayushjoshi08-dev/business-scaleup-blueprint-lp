import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyAYaapYNFYyaYdMjSPvWATNJWlmADVMMP4",
    authDomain: "business-labs.firebaseapp.com",
    projectId: "business-labs",
    storageBucket: "business-labs.firebasestorage.app",
    messagingSenderId: "236065431433",
    appId: "1:236065431433:web:bc293dede0e88eef8a8b58",
    measurementId: "G-F07DNBNQW4",
};

// Every lead this landing page writes is tagged with this ID, and the admin
// dashboard only loads leads carrying it. Change it per landing page / event.
const LANDING_PAGE_ID = "bgw-online-29nov-Google-WSS";

// Firestore doc (in the "settings" collection) holding this landing page's
// runtime settings — currently the hashed coupon code(s) in its `Coupon` field.
const SETTINGS_DOC_ID = "Mumbai-Lp-settings";

// Existing Business Lab SMS service, also used by the India Rentals lead form.
const OTP_SMS_URL = "https://busniesslab-server.onrender.com/api/sms/send-otp";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

export { db, LANDING_PAGE_ID, SETTINGS_DOC_ID, OTP_SMS_URL };

