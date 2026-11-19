import {
  getDocFromServer,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { db, OTP_SMS_URL } from "./config.js";

export const OTP_LENGTH = 5;
export const OTP_VALID_FOR_MS = 10 * 60 * 1000;
export const OTP_RESEND_DELAY_MS = 30 * 1000;
const MAX_ATTEMPTS = 5;

export function newOtpChallenge() {
  // Rejection sampling avoids both Math.random() and modulo bias.
  const random = new Uint32Array(1);
  const range = 90000;
  const ceiling = Math.floor(2 ** 32 / range) * range;
  do crypto.getRandomValues(random); while (random[0] >= ceiling);
  return {
    otp: String(10000 + random[0] % range),
    otpExpiresAt: Date.now() + OTP_VALID_FOR_MS
  };
}

export async function sendOtp(phone, otp) {
  const controller = new AbortController();
  // Allow the SMS service time to wake and perform its provider retries.
  const timer = setTimeout(() => controller.abort(), 70000);
  try {
    const response = await fetch(OTP_SMS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipient: `91${phone}`, otp }),
      signal: controller.signal
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error("The SMS service did not respond. Please request another code.");
    }
    if (!response.ok || result.success !== true || result.data?.return === false) {
      throw new Error("We couldn't send the SMS. Check your number and request another code.");
    }
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("The SMS request timed out. If a code arrives, you can still enter it, or request another code.");
    }
    if (error instanceof TypeError) {
      throw new Error("The SMS service couldn't be reached. Check your connection and request another code.");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function readOtpLead(ref) {
  const snapshot = await getDocFromServer(ref);
  return snapshot.exists() ? snapshot.data() : null;
}

export async function saveLeadChallenge(ref, lead, challenge, replaceChallenge = false) {
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) {
      // Creation still triggers the existing immediate CRM and Sheet delivery.
      transaction.set(ref, {
        ...lead,
        ...challenge,
        isVerified: false,
        verifiedAt: null,
        otpVerificationAttempts: 0,
        otpCreatedAt: serverTimestamp(),
        detailsSubmittedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      return { ...challenge, isVerified: false };
    }
    const data = snapshot.data();
    if (data.isVerified === true) {
      if (data.phone !== lead.phone || data.email !== lead.email) {
        throw new Error("This registration has already been verified with different details.");
      }
      return data;
    }
    if (data.otp === challenge.otp || (!replaceChallenge && data.otp) || Number(data.otpExpiresAt) > challenge.otpExpiresAt) {
      // A timed-out create may already have succeeded. Never overwrite its
      // timestamps, CRM/Sheet results, verification attempts, or a newer code.
      return data;
    }
    // Resends and corrected details update the SAME lead. Delivery flags are
    // owned by the existing Firebase function and must never be reset here.
    const { crmPushed, sheetPushed, createdAtIso, ...details } = lead;
    transaction.update(ref, {
      ...details,
      ...challenge,
      isVerified: false,
      verifiedAt: null,
      otpVerificationAttempts: 0,
      otpCreatedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    return { ...challenge, isVerified: false };
  });
}

export async function verifyLeadOtp(ref, code) {
  const result = await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) return { error: "Your details haven't been saved yet. Retry saving them first." };
    const data = snapshot.data();
    if (data.isVerified === true) return { verified: true };
    if (!data.otp || !Number.isFinite(data.otpExpiresAt) || Date.now() >= data.otpExpiresAt) {
      return { error: "This code has expired. Request a new code below." };
    }
    const attempts = Number(data.otpVerificationAttempts) || 0;
    if (attempts >= MAX_ATTEMPTS) return { error: "Too many incorrect attempts. Request a new code below." };
    if (String(data.otp) !== code) {
      transaction.update(ref, {
        otpVerificationAttempts: attempts + 1,
        updatedAt: serverTimestamp()
      });
      const remaining = MAX_ATTEMPTS - attempts - 1;
      return { error: remaining ? `That code doesn't match. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.` : "Too many incorrect attempts. Request a new code below." };
    }
    transaction.update(ref, {
      isVerified: true,
      verifiedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    return { verified: true };
  });
  // Throw AFTER the transaction commits so incorrect-attempt counts persist.
  if (result.error) throw new Error(result.error);
  return true;
}
