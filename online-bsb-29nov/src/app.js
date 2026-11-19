var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// src/lead.js — the lead page (no payment). Bundle of the popup form, the thank-you page and the page widgets.
// src/lead-store.js
import {
  doc,
  collection
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { db } from "./config.js";
import {
  OTP_LENGTH, OTP_RESEND_DELAY_MS, newOtpChallenge, sendOtp,
  readOtpLead, saveLeadChallenge, verifyLeadOtp
} from "./otp.js";
// The lead page has its own collection: the payment page (src/app.js) keeps writing to "Payments-WSS-Mumbai".
// A Firebase function (functions/service/bsb-lead.js) pushes every new document here to the CRM and the lead sheet.
var LEADS_COLLECTION = "leads-bsb-mumbai";
var LEAD_PAGE_ID = "bsb-online-meta-lead-page";
var WRITE_TIMEOUT_MS = 8e3;
var ATTEMPTS = 2;
function withTimeout(promise, ms = WRITE_TIMEOUT_MS) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Firestore request timed out")), ms);
    })
  ]).finally(() => clearTimeout(timer));
}
async function retry(label, fn) {
  let lastError = null;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      return await withTimeout(fn());
    } catch (error) {
      lastError = error;
      console.error(`${label} attempt ${attempt} failed:`, error);
      if (error?.code === "permission-denied") break;
      if (attempt < ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, 800 * attempt));
    }
  }
  throw lastError;
}
function newLeadRef() {
  return doc(collection(db, LEADS_COLLECTION));
}
function backupLocally(key, data) {
  try {
    const list = JSON.parse(localStorage.getItem(key) || "[]");
    list.push({ ...data, savedAt: (/* @__PURE__ */ new Date()).toISOString() });
    localStorage.setItem(key, JSON.stringify(list.slice(-10)));
  } catch {
  }
}

// src/thank-you.js
var EVENT_TITLE = "Business ScaleUp Blueprint \u2014 Free Online Workshop";
var EVENT_LOCATION = "Online (Zoom)";
var EVENT_DETAILS = "The live online workshop runs from 10:00 AM to 1:00 PM IST.";
var EVENT_START = "20261129T043000Z";
var EVENT_END = "20261129T073000Z";
function trackLeadOnce(id, firstName) {
  const leadId = id || "lead";
  const key = "bsboLeadTracked:" + leadId;
  try {
    if (sessionStorage.getItem(key) || localStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    localStorage.setItem(key, "1");
  } catch {
  }
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: "generate_lead",
    lead_id: leadId,
    landing_page: LEAD_PAGE_ID,
    content_name: "Business ScaleUp Blueprint Online"
  });
  window.dataLayer.push({
    event: "lead",
    lead_id: leadId,
    landing_page: LEAD_PAGE_ID
  });
  if (typeof window.fbq === "function") {
    window.fbq("track", "Lead", { content_name: "Business ScaleUp Blueprint Online" }, { eventID: leadId });
  }
}
async function runThankYou() {
  const params = new URLSearchParams(window.location.search);
  let id = params.get("id") || "";
  if (!id) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(OTP_SESSION_KEY) || "null");
      if (saved?.id) id = saved.id;
    } catch {}
  }
  const check = document.getElementById("ty-check");
  const retryButton = document.getElementById("ty-retry");
  if (retryButton) retryButton.hidden = true;

  // Reveal thank-you section immediately without bouncing or waiting
  const verificationEl = document.getElementById("ty-verification");
  if (verificationEl) verificationEl.hidden = true;
  const mainEl = document.getElementById("main");
  if (mainEl) mainEl.hidden = false;

  try { sessionStorage.removeItem(OTP_SESSION_KEY); } catch {}
  const firstName = (params.get("name") || "").trim().split(/\s+/)[0].slice(0, 40);
  const heading = document.querySelector(".ty-hero h1");
  if (heading && firstName) heading.textContent = `${firstName}, your registration is incomplete.`;
  const gcalLink = document.getElementById("gcal-link");
  if (gcalLink) gcalLink.href = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(EVENT_TITLE)}&dates=${EVENT_START}/${EVENT_END}&details=${encodeURIComponent(EVENT_DETAILS)}&location=${encodeURIComponent(EVENT_LOCATION)}`;
  document.getElementById("ics-link")?.addEventListener("click", (event) => {
    event.preventDefault();
    const escapeCommas = (text) => text.replace(/,/g, "\\,");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Business ScaleUp Blueprint//Online//EN",
      "BEGIN:VEVENT",
      "UID:bsb-online-29nov2026@businessscaleupblueprint",
      "DTSTAMP:20260101T000000Z",
      `DTSTART:${EVENT_START}`,
      `DTEND:${EVENT_END}`,
      `SUMMARY:${EVENT_TITLE}`,
      `LOCATION:${escapeCommas(EVENT_LOCATION)}`,
      `DESCRIPTION:${escapeCommas(EVENT_DETAILS)}`,
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "business-scaleup-blueprint-online.ics";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1e3);
  });
}

// src/main.js
var require_main = __commonJS({
  "src/main.js"() {
    var $ = (sel, root = document) => root.querySelector(sel);
    var $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var countdowns = $$("[data-countdown]");
    function tick() {
      countdowns.forEach((box) => {
        const left = Math.max(0, new Date(box.dataset.countdown).getTime() - Date.now());
        const parts = {
          d: Math.floor(left / 864e5),
          h: Math.floor(left % 864e5 / 36e5),
          m: Math.floor(left % 36e5 / 6e4),
          s: Math.floor(left % 6e4 / 1e3)
        };
        for (const [key, value] of Object.entries(parts)) {
          const el = $(`[data-cd="${key}"]`, box);
          if (el) el.textContent = String(value).padStart(2, "0");
        }
      });
    }
    if (countdowns.length) {
      tick();
      setInterval(tick, 1e3);
    }
    $$("[data-carousel]").forEach((carousel) => {
      const track = $(".car-track", carousel);
      const prev = $(".prev", carousel);
      const next = $(".next", carousel);
      if (!track) return;
      const step = () => {
        const first = track.firstElementChild;
        if (!first) return 300;
        const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
        return first.getBoundingClientRect().width + gap;
      };
      const sync = () => {
        const max = track.scrollWidth - track.clientWidth - 2;
        if (prev) prev.disabled = track.scrollLeft <= 2;
        if (next) next.disabled = track.scrollLeft >= max;
      };
      prev?.addEventListener("click", () => track.scrollBy({ left: -step(), behavior: reduceMotion ? "auto" : "smooth" }));
      next?.addEventListener("click", () => track.scrollBy({ left: step(), behavior: reduceMotion ? "auto" : "smooth" }));
      track.addEventListener("scroll", sync, { passive: true });
      window.addEventListener("resize", sync);
      sync();
    });
    var counters = $$("[data-count]");
    var fmt = (el, value) => {
      el.textContent = (el.dataset.prefix || "") + Math.round(value).toLocaleString("en-US") + (el.dataset.suffix || "");
    };
    var finalize = (el) => fmt(el, Number(el.dataset.count));
    if (!("IntersectionObserver" in window) || reduceMotion) {
      counters.forEach(finalize);
    } else {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          io.unobserve(entry.target);
          const el = entry.target;
          const target = Number(el.dataset.count);
          const start = performance.now();
          const run = (now) => {
            const p = Math.min(1, (now - start) / 1400);
            fmt(el, target * (1 - Math.pow(1 - p, 3)));
            if (p < 1) requestAnimationFrame(run);
          };
          requestAnimationFrame(run);
        });
      }, { threshold: 0.4 });
      counters.forEach((el) => {
        fmt(el, 0);
        io.observe(el);
      });
    }
    var lastFocus = null;
    function openModal2(modal) {
      lastFocus = document.activeElement;
      modal.hidden = false;
      document.body.classList.add("no-scroll");
    }
    function closeModal2(modal) {
      if (modal.id === "lead-modal" && window.__bsbSubmitBusy) return;
      modal.hidden = true;
      document.body.classList.remove("no-scroll");
      if (modal.id === "yt-modal") $("iframe", modal).src = "";
      lastFocus?.focus?.();
    }
    $$(".modal").forEach((modal) => {
      modal.addEventListener("click", (event) => {
        if (event.target === modal || event.target.closest("[data-close]")) closeModal2(modal);
      });
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      $$(".modal").filter((m) => !m.hidden).forEach(closeModal2);
    });
    var facade = $(".vsl-facade");
    if (facade) {
      facade.addEventListener("click", () => {
        const video = document.createElement("video");
        video.controls = true;
        video.autoplay = true;
        video.playsInline = true;
        video.preload = "auto";
        video.setAttribute("poster", $("img", facade).src);
        video.src = facade.dataset.vsl;
        facade.replaceWith(video);
        video.play().catch(() => {
        });
      });
    }
    var ytModal = $("#yt-modal");
    $$("[data-yt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("iframe", ytModal).src = `https://www.youtube-nocookie.com/embed/${btn.dataset.yt}?autoplay=1&rel=0`;
        openModal2(ytModal);
      });
    });
    var bar = $("#m-bar");
    if (bar && "IntersectionObserver" in window) {
      const watch = { hero: true, passes: false, foot: false, disc: false };
      const apply = () => {
        const on = !watch.hero && !watch.passes && !watch.foot && !watch.disc;
        bar.classList.toggle("show", on);
        bar.setAttribute("aria-hidden", String(!on));
        const barCta = $("button, a", bar);
        if (barCta) barCta.tabIndex = on ? 0 : -1;
      };
      const observe = (el, key) => el && new IntersectionObserver(([entry]) => {
        watch[key] = entry.isIntersecting;
        apply();
      }).observe(el);
      observe($(".hero-cta-m .btn") || $(".et-cta") || $(".hero .btn"), "hero");
      observe($("#passes"), "passes");
      observe($("footer"), "foot");
      observe($(".disclaimer"), "disc");
    }
  }
});

// src/lead-form.js
var PRODUCT_NAME = "Business ScaleUp Blueprint \u2014 Online Workshop";
var TRACKING_PARAMS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
  "fbclid",
  "msclkid",
  "ttclid",
  "click_id",
  "clickid",
  "cid",
  "adset_id",
  "adsetid",
  "campaign_id",
  "campaignid",
  "ad_id",
  "adid"
];
var ATTRIBUTION_KEY = "bsa:attribution";
var LAST_LEAD_KEY = "bsbo:lastLead";
var DUPLICATE_WINDOW_MS = 30 * 60 * 1e3;
var SUBMIT_LABEL = "Apply to Register for the Online Workshop";
var submitting = false;
var OTP_SESSION_KEY = "bsbo:otpSession:v1";
var OTP_RESEND_QUOTA_KEY = "bsa:otpResendQuota:v1";
var OTP_RESEND_LIMIT = 2;
var OTP_RESEND_WINDOW_MS = 24 * 60 * 60 * 1000;
var otpSession = null;
// Answers to the two questions asked before the registration form.
var gateAnswers = { gst: "", turnover: "" };
var otpSaving = false;
var otpSending = false;
var otpVerifying = false;
var otpRestoring = false;
var otpTimer = null;
function syncBusyFlag() {
  window.__bsbSubmitBusy = submitting || otpVerifying;
}
function leadElements() {
  return {
    modal: document.getElementById("lead-modal"),
    form: document.getElementById("lead-form"),
    message: document.getElementById("lead-err"),
    submit: document.getElementById("lead-submit")
  };
}
function showMessage(text) {
  const { message } = leadElements();
  if (!message) return;
  message.textContent = text;
  message.hidden = false;
}
function clearMessage() {
  const { form, message } = leadElements();
  if (message) message.hidden = true;
  form?.querySelectorAll('[data-validation-error="true"]').forEach((field) => {
    field.removeAttribute("aria-invalid");
    field.removeAttribute("aria-describedby");
    delete field.dataset.validationError;
  });
}
function setSubmitState(label, busy) {
  const { submit } = leadElements();
  if (!submit) return;
  submitting = busy;
  submit.textContent = label;
  submit.disabled = busy;
  syncBusyFlag();
}
// The popup asks two questions before the form: "gst" -> ("sorry" | "turnover") -> "form".
function showGate(step) {
  const { form } = leadElements();
  const onForm = step === "form";
  document.getElementById("lead-gate").hidden = onForm;
  form.hidden = !onForm;
  document.getElementById("gate-gst").hidden = step !== "gst";
  document.getElementById("gate-turnover").hidden = step !== "turnover";
  document.getElementById("gate-sorry").hidden = step !== "sorry";
  document.getElementById("lead-pass").hidden = !onForm;
  // The "Apply to Register for the Online Workshop" heading only appears once the form is shown.
  document.getElementById("lead-title").hidden = !onForm;
  const card = document.querySelector(`#gate-${step} .gate-card`);
  if (card) card.focus({ preventScroll: true });
}
function openModal() {
  const { modal, form } = leadElements();
  if (!modal || !form) return;
  const showingOtp = !document.getElementById("lead-otp").hidden;
  document.getElementById("lead-title").textContent = showingOtp ? "Verify your mobile number" : "Apply to Register for the Online Workshop";
  document.getElementById("lead-pass").textContent = showingOtp ? "Step 2 of 2 · Mobile verification" : "Step 1 of 2 · Your details";
  const answered = gateAnswers.gst === "Yes" && Boolean(gateAnswers.turnover);
  const onForm = showingOtp || Boolean(otpSession) || answered;
  if (!onForm) gateAnswers = { gst: "", turnover: "" };
  clearMessage();
  modal.hidden = false;
  showGate(onForm ? "form" : "gst");
  document.body.classList.add("no-scroll");
  if (!submitting && !otpSession) setSubmitState(SUBMIT_LABEL, false);
  if (onForm) window.requestAnimationFrame(() => (showingOtp ? form.elements.otp : form.elements.name).focus({ preventScroll: true }));
}
function normalizePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}
function getParamCaseInsensitive(params, targetKey) {
  const direct = params.get(targetKey);
  if (direct) return direct;
  const lower = targetKey.toLowerCase();
  for (const [k, v] of params.entries()) {
    if (k.toLowerCase() === lower && v) return v;
  }
  return "";
}
function rememberAttribution() {
  try {
    const params = new URLSearchParams(window.location.search);
    if (!TRACKING_PARAMS.some((key) => getParamCaseInsensitive(params, key))) return;
    localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify({
      search: window.location.search,
      url: window.location.href,
      referrer: document.referrer || "",
      at: Date.now()
    }));
  } catch {
  }
}
function attributionSource() {
  const live = new URLSearchParams(window.location.search);
  const liveSource = { params: live, url: window.location.href, referrer: document.referrer || "", at: Date.now() };
  if (TRACKING_PARAMS.some((key) => getParamCaseInsensitive(live, key))) return liveSource;
  try {
    const stored = JSON.parse(localStorage.getItem(ATTRIBUTION_KEY) || "null");
    if (stored?.search) {
      return {
        params: new URLSearchParams(stored.search),
        url: stored.url || window.location.href,
        referrer: stored.referrer || document.referrer || "",
        at: Number(stored.at) || Date.now()
      };
    }
  } catch {
  }
  return liveSource;
}
function firstParam(params, ...keys) {
  for (const key of keys) {
    const value = getParamCaseInsensitive(params, key);
    if (value) return value;
  }
  return "";
}
function getCookie(name) {
  try {
    const hit = document.cookie.split("; ").find((part) => part.startsWith(`${name}=`));
    return hit ? decodeURIComponent(hit.slice(name.length + 1)) : "";
  } catch {
    return "";
  }
}
function readMetaIds(fbclid, clickedAt) {
  const fbp = getCookie("_fbp");
  let fbc = getCookie("_fbc");
  if (!fbc && fbclid) fbc = `fb.1.${clickedAt || Date.now()}.${fbclid}`;
  return { fbp, fbc };
}
function defaultUtmParams(live) {
  const raw = document.body?.dataset?.utmDefault || "";
  if (!raw) return new URLSearchParams();
  if (TRACKING_PARAMS.some((key) => getParamCaseInsensitive(live, key))) return new URLSearchParams();
  return new URLSearchParams(raw);
}
function getLandingPageAttribution() {
  const { params, url, referrer, at } = attributionSource();
  const allParams = Array.from(params.entries()).reduce((queryParams, [key, value]) => {
    if (queryParams[key] === void 0) queryParams[key] = value;
    else if (Array.isArray(queryParams[key])) queryParams[key].push(value);
    else queryParams[key] = [queryParams[key], value];
    return queryParams;
  }, {});
  const fbclid = getParamCaseInsensitive(params, "fbclid") || "";
  const utmDefaults = defaultUtmParams(params);
  const { fbp, fbc } = readMetaIds(fbclid, at);
  return {
    landingPageUrl: url,
    landingPagePath: window.location.pathname,
    landingPageHost: window.location.host,
    landingPageParams: allParams,
    referrer,
    userAgent: navigator.userAgent,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "",
    utmSource: getParamCaseInsensitive(params, "utm_source") || utmDefaults.get("utm_source") || "direct",
    utmMedium: getParamCaseInsensitive(params, "utm_medium") || utmDefaults.get("utm_medium") || "organic",
    utmCampaign: getParamCaseInsensitive(params, "utm_campaign") || utmDefaults.get("utm_campaign") || "none",
    utmTerm: getParamCaseInsensitive(params, "utm_term") || "",
    utmContent: getParamCaseInsensitive(params, "utm_content") || "",
    gclid: getParamCaseInsensitive(params, "gclid") || "",
    fbclid,
    fbp,
    fbc,
    msclkid: getParamCaseInsensitive(params, "msclkid") || "",
    ttclid: getParamCaseInsensitive(params, "ttclid") || "",
    clickId: firstParam(params, "click_id", "clickid", "cid"),
    adsetId: firstParam(params, "adset_id", "adsetid"),
    campaignId: firstParam(params, "campaign_id", "campaignid"),
    adId: firstParam(params, "ad_id", "adid")
  };
}
// What the page collects. Everything is required: this form is the whole qualification step.
function readForm(form) {
  const field = (name) => String(form.elements[name]?.value || "").trim();
  return {
    name: field("name").replace(/\s+/g, " "),
    email: field("email").toLowerCase(),
    phone: normalizePhone(field("whatsapp")),
    // Answered in the two steps before the form (see showGate).
    gstRegistered: gateAnswers.gst,
    turnover2Cr: gateAnswers.turnover,
  };
}
function validate(values) {
  if (values.name.length < 2) return ["name", "Please enter your full name."];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) return ["email", "Please enter a valid email address."];
  if (!/^[6-9]\d{9}$/.test(values.phone)) return ["whatsapp", "Please enter a valid 10-digit mobile number."];
  if (values.gstRegistered !== "Yes") return ["gstRegistered", "Please answer the two questions before registering."];
  if (!values.turnover2Cr) return ["turnover2Cr", "Please answer the two questions before registering."];
  if (values.name.length > 80) return ["name", "Please enter a shorter name."];
  return null;
}
function buildLead(values) {
  const attribution = getLandingPageAttribution();
  return {
    name: values.name,
    fullName: values.name,
    email: values.email,
    phone: values.phone,
    phoneNumber: values.phone,
    whatsappNumber: values.phone,
    gstRegistered: values.gstRegistered,
    turnover2Cr: values.turnover2Cr,
    product: PRODUCT_NAME,
    ...attribution,
    currentUrl: attribution.landingPageUrl,
    pageUrl: attribution.landingPageUrl,
    // OTP verification is an additional flag; creation still immediately
    // triggers the existing Firebase function's CRM and Sheet delivery.
    landingPageId: LEAD_PAGE_ID,
    leadStatus: "lead_submitted",
    detailsStatus: "submitted",
    crmPushed: false,
    sheetPushed: false,
    leadSource: "landing_page",
    source: "index-popup",
    createdBy: "bot",
    createdAtIso: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function goToThankYou(id, name, phone) {
  const params = new URLSearchParams();
  if (id) params.set("id", id);
  const firstName = String(name || "").trim().split(/\s+/)[0];
  if (firstName) params.set("name", firstName);
  if (phone) params.set("phone", phone);
  window.location.href = `thank-you.html?${params.toString()}`;
}
function recentDuplicate(values) {
  try {
    const last = JSON.parse(localStorage.getItem(LAST_LEAD_KEY) || "null");
    const sig = `${values.phone}|${values.email}`;
    if (last?.sig === sig && last.id && Date.now() - Number(last.at) < DUPLICATE_WINDOW_MS) return last;
  } catch {
  }
  return null;
}
function rememberLead(values, id) {
  try {
    localStorage.setItem(LAST_LEAD_KEY, JSON.stringify({ sig: `${values.phone}|${values.email}`, id, at: Date.now() }));
  } catch {
  }
}

function persistOtpSession() {
  try {
    sessionStorage.setItem(OTP_SESSION_KEY, JSON.stringify(otpSession));
  } catch {
    // The in-memory session still permits verification if storage is blocked.
  }
}

function resendQuotaKey(phone) {
  return `${OTP_RESEND_QUOTA_KEY}:${phone}`;
}

function readOtpResendQuota(phone, now = Date.now()) {
  let quota = null;
  try {
    quota = JSON.parse(localStorage.getItem(resendQuotaKey(phone)) || "null");
  } catch {
    // Fall back to the saved tab session if persistent browser storage is unavailable.
  }
  if ((!quota || !Number.isFinite(quota.resetAt) || !Number.isFinite(quota.count)) &&
      otpSession?.values?.phone === phone) {
    quota = { count: Number(otpSession.resendCount) || 0, resetAt: Number(otpSession.resendResetAt) || 0 };
  }
  if (!quota || !Number.isFinite(quota.resetAt) || now >= quota.resetAt) {
    return { count: 0, resetAt: 0 };
  }
  return { count: Math.max(0, Math.min(OTP_RESEND_LIMIT, Number(quota.count) || 0)), resetAt: quota.resetAt };
}

function saveOtpResendQuota(phone, quota) {
  if (otpSession?.values?.phone === phone) {
    otpSession.resendCount = quota.count;
    otpSession.resendResetAt = quota.resetAt;
    persistOtpSession();
  }
  try {
    localStorage.setItem(resendQuotaKey(phone), JSON.stringify(quota));
  } catch {
    // The current tab still enforces the limit through its saved OTP session.
  }
}

function consumeOtpResend(phone, now = Date.now()) {
  const quota = readOtpResendQuota(phone, now);
  if (quota.count >= OTP_RESEND_LIMIT) return { allowed: false, ...quota };
  const next = { count: quota.count + 1, resetAt: now + OTP_RESEND_WINDOW_MS };
  saveOtpResendQuota(phone, next);
  return { allowed: true, ...next };
}

function formatResendWait(ms) {
  const totalMinutes = Math.max(1, Math.ceil(ms / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

function setOtpStep(visible) {
  const fields = document.getElementById("lead-fields");
  const otp = document.getElementById("lead-otp");
  fields.hidden = visible;
  fields.disabled = visible;
  otp.hidden = !visible;
  otp.disabled = !visible;
  document.getElementById("lead-title").textContent = visible ? "Verify your mobile number" : "Apply to Register for the Online Workshop";
  document.getElementById("lead-pass").textContent = visible ? "Step 2 of 2 · Mobile verification" : "Step 1 of 2 · Your details";
  if (otpTimer) clearInterval(otpTimer);
  otpTimer = visible ? setInterval(renderOtpState, 1000) : null;
  if (visible) {
    renderOtpState();
    window.requestAnimationFrame(() => {
      otp.scrollIntoView({ block: "nearest" });
      document.getElementById("lead-otp-code").focus({ preventScroll: true });
    });
  }
}

function renderOtpState() {
  if (!otpSession) return;
  const busy = otpSaving || otpSending || otpVerifying || otpRestoring;
  const cooldown = Math.max(0, Math.ceil((otpSession.lastSentAt + OTP_RESEND_DELAY_MS - Date.now()) / 1000));
  const seconds = Math.max(0, Math.ceil((otpSession.otpExpiresAt - Date.now()) / 1000));
  const verified = otpSession.isVerified === true;
  document.getElementById("otp-phone").textContent = `+91 ${otpSession.values.phone}`;
  document.getElementById("otp-delivery").textContent = otpSending ? "Sending a 5-digit code by SMS to" : otpSession.smsSent ? "A 5-digit code was sent by SMS to" : "Request a 5-digit code by SMS for";
  document.querySelector(".otp-label").hidden = verified;
  document.getElementById("lead-otp-code").disabled = verified;
  document.getElementById("otp-help").hidden = verified;
  document.getElementById("otp-help").textContent = seconds ? `Code expires in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}.` : "Code expired. Request a new code below.";
  const verify = document.getElementById("otp-verify");
  verify.disabled = !otpSession.saved || otpSaving || otpRestoring || otpVerifying;
  verify.textContent = otpVerifying ? "Verifying…" : verified ? "Continue" : "Verify & continue";
  const resend = document.getElementById("otp-resend");
  const resendQuota = readOtpResendQuota(otpSession.values.phone);
  const resendLocked = resendQuota.count >= OTP_RESEND_LIMIT;
  const resendWait = resendLocked ? Math.max(0, resendQuota.resetAt - Date.now()) : 0;
  resend.disabled = verified || busy || cooldown > 0 || resendLocked;
  resend.textContent = otpSending ? "Sending code…" : cooldown ? `Resend code in ${cooldown}s` : resendLocked ? `Try again in ${formatResendWait(resendWait)}` : `Resend code (${OTP_RESEND_LIMIT - resendQuota.count} left)`;
  document.getElementById("otp-edit").disabled = busy;
  const retrySave = document.getElementById("otp-save-retry");
  retrySave.hidden = otpSession.saved || otpSaving || otpRestoring;
  retrySave.disabled = busy;
  const status = document.getElementById("otp-status");
  const text = otpRestoring ? "Restoring your registration…" : otpVerifying ? "Checking your code…" : verified ? "Your mobile number is verified. Continue to your confirmation." : resendLocked ? "You’ve used both resend attempts. You can request another code after 24 hours." : otpSaving ? "Saving your details…" : otpSending ? "Your details are saved. Waiting for the SMS service…" : otpSession.saved ? "Your details are saved. Verify your mobile number to continue." : "Your details still need to be saved. Retry saving to continue.";
  // Avoid announcing identical live-region content every countdown tick.
  if (status.textContent !== text) status.textContent = text;
}

function useStoredChallenge(data) {
  if (data.otp) otpSession.otp = String(data.otp);
  if (Number.isFinite(data.otpExpiresAt)) otpSession.otpExpiresAt = data.otpExpiresAt;
  otpSession.isVerified = data.isVerified === true;
}

async function requestLeadOtp({ send = true, replace = false, resend = false } = {}) {
  if (!otpSession || otpSaving || otpSending || otpVerifying || otpRestoring) return;
  const session = otpSession;
  if (resend) {
    const quota = consumeOtpResend(session.values.phone);
    if (!quota.allowed) {
      showMessage("You’ve used both resend attempts. You can request another code after 24 hours.");
      renderOtpState();
      return;
    }
    Object.assign(session, newOtpChallenge());
    document.getElementById("lead-otp-code").value = "";
  }
  const ref = doc(db, LEADS_COLLECTION, session.id);
  otpSaving = true;
  otpSending = send;
  if (send) {
    session.lastSentAt = Date.now();
    session.smsSent = false;
  }
  persistOtpSession();
  clearMessage();
  renderOtpState();
  // Both operations start before either is awaited. Neither request depends on
  // CRM/Sheet delivery, and a failure retains the SAME id for recovery.
  const save = retry("saveLeadChallenge", () => saveLeadChallenge(ref, session.lead, {
    otp: session.otp, otpExpiresAt: session.otpExpiresAt
  }, replace)).then((data) => {
    session.saved = true;
    useStoredChallenge(data);
    rememberLead(session.values, session.id);
  }).catch(() => {
    session.saved = false;
    backupLocally("bsbUnsavedLeads", { ...session.lead, docId: session.id });
    showMessage("We couldn't save your details. Use ‘Retry saving details’ before continuing. Your code and registration ID have been kept for this tab.");
  }).finally(() => {
    otpSaving = false;
    persistOtpSession();
    renderOtpState();
  });
  const sms = send ? sendOtp(session.values.phone, session.otp).then(() => {
    session.smsSent = true;
  }).catch((error) => {
    showMessage(error.message);
  }).finally(() => {
    otpSending = false;
    persistOtpSession();
    renderOtpState();
  }) : Promise.resolve();
  await Promise.allSettled([save, sms]);
}

async function verifySubmittedOtp() {
  if (!otpSession || !otpSession.saved || otpSaving || otpVerifying || otpRestoring) return;
  const input = document.getElementById("lead-otp-code");
  const code = input.value.trim();
  if (!otpSession.isVerified && !new RegExp(`^\\d{${OTP_LENGTH}}$`).test(code)) {
    showMessage(`Enter the ${OTP_LENGTH}-digit code from your SMS.`);
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }
  clearMessage();
  otpVerifying = true;
  syncBusyFlag();
  renderOtpState();
  try {
    await withTimeout(verifyLeadOtp(doc(db, LEADS_COLLECTION, otpSession.id), code), 20000);
    otpSession.isVerified = true;
    persistOtpSession();
    if (otpTimer) clearInterval(otpTimer);
    goToThankYou(otpSession.id, otpSession.values.name, otpSession.values.phone);
  } catch (error) {
    const message = error.code || error.message === "Firestore request timed out" ? "We couldn't confirm your code. Check your connection and try again." : error.message;
    showMessage(message);
    input.setAttribute("aria-invalid", "true");
    input.select();
    input.focus();
  } finally {
    otpVerifying = false;
    syncBusyFlag();
    renderOtpState();
  }
}

async function restoreOtpSession() {
  let saved;
  try {
    saved = JSON.parse(sessionStorage.getItem(OTP_SESSION_KEY) || "null");
    if (!saved || saved.version !== 1 || !/^[A-Za-z0-9_-]{1,128}$/.test(saved.id) || !saved.lead || !saved.values || validate(saved.values) || !Number.isFinite(saved.startedAt) || Date.now() - saved.startedAt > 24 * 60 * 60 * 1000) return;
  } catch {
    return;
  }
  otpSession = saved;
  gateAnswers = { gst: saved.values.gstRegistered || "", turnover: saved.values.turnover2Cr || "" };
  otpRestoring = true;
  const { form } = leadElements();
  for (const [key, value] of Object.entries(saved.values)) {
    const field = form.elements[key === "phone" ? "whatsapp" : key];
    if (field) field.value = value;
  }
  setOtpStep(true);
  try {
    const data = await withTimeout(readOtpLead(doc(db, LEADS_COLLECTION, saved.id)), 15000);
    saved.saved = Boolean(data);
    if (data) useStoredChallenge(data);
  } catch {
    saved.saved = false;
    showMessage("We couldn't restore your registration. Check your connection, then retry saving details.");
  } finally {
    otpRestoring = false;
    persistOtpSession();
    renderOtpState();
  }
}

async function submitLead(event) {
  event.preventDefault();
  event.stopImmediatePropagation?.();
  if (!document.getElementById("lead-otp").hidden) {
    await verifySubmittedOtp();
    return;
  }
  if (submitting) return;
  const { form } = leadElements();
  const values = readForm(form);
  const problem = validate(values);
  if (problem) {
    clearMessage();
    showMessage(problem[1]);
    const control = form.elements[problem[0]];
    const field = control?.tagName ? control : control?.[0];
    if (field) {
      field.dataset.validationError = "true";
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", "lead-err");
      field.focus();
    }
    return;
  }
  clearMessage();
  setSubmitState("Preparing verification…", true);
  try {
    const previous = otpSession || recentDuplicate(values);
    let existing = null;
    if (previous?.id) existing = await withTimeout(readOtpLead(doc(db, LEADS_COLLECTION, previous.id)), 15000);
    if (existing?.isVerified === true && normalizePhone(existing.phone) === values.phone && existing.email === values.email) {
      goToThankYou(previous.id, values.name, values.phone);
      return;
    }
    // Correcting details while pending keeps the same document, including any
    // CRM/Sheet push results. A verified registration gets its own new record.
    const id = previous?.id && existing?.isVerified !== true ? previous.id : newLeadRef().id;
    const unchanged = existing?.otp && Number(existing.otpExpiresAt) > Date.now() && Number(existing.otpVerificationAttempts || 0) < 5 &&
      ["name", "email", "phone", "gstRegistered", "turnover2Cr"].every((key) => existing[key] === values[key]);
    const challenge = unchanged ? { otp: String(existing.otp), otpExpiresAt: existing.otpExpiresAt } : newOtpChallenge();
    otpSession = {
      version: 1, id, values, lead: buildLead(values), ...challenge,
      startedAt: previous?.startedAt || Date.now(),
      saved: Boolean(existing), isVerified: false,
      smsSent: Boolean(unchanged && previous?.smsSent),
      lastSentAt: unchanged ? Number(previous?.lastSentAt) || 0 : 0
    };
    persistOtpSession();
    setSubmitState(SUBMIT_LABEL, false);
    setOtpStep(true);
    if (!unchanged || !otpSession.smsSent) await requestLeadOtp({ replace: !unchanged });
  } catch {
    setSubmitState(SUBMIT_LABEL, false);
    showMessage("We couldn't prepare verification. Check your connection and try again. Your existing registration has been kept.");
  }
}
function initializeLeadForm() {
  const { form } = leadElements();
  if (!form) return;
  const leadSubmitBtn = document.getElementById("lead-submit");
  if (leadSubmitBtn) {
    leadSubmitBtn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopImmediatePropagation?.();
      submitLead(event);
    });
  }
  form.addEventListener("submit", submitLead);
  document.getElementById("lead-otp-code").addEventListener("input", (event) => {
    event.target.value = event.target.value.replace(/\D/g, "").slice(0, OTP_LENGTH);
    event.target.removeAttribute("aria-invalid");
  });
  document.getElementById("otp-resend").addEventListener("click", () => {
    if (!otpSession || otpSaving || otpSending || otpVerifying || otpRestoring || Date.now() - otpSession.lastSentAt < OTP_RESEND_DELAY_MS) return;
    requestLeadOtp({ replace: true, resend: true });
  });
  document.getElementById("otp-save-retry").addEventListener("click", () => requestLeadOtp({ send: false, replace: true }));
  document.getElementById("otp-edit").addEventListener("click", () => {
    if (otpSaving || otpSending || otpVerifying || otpRestoring) return;
    clearMessage();
    setOtpStep(false);
    form.elements.whatsapp.focus();
  });
  form.elements.whatsapp.addEventListener("input", (event) => {
    event.target.value = event.target.value.replace(/[^\d+\s-]/g, "").slice(0, 16);
  });
  document.getElementById("lead-gate").addEventListener("click", (event) => {
    const card = event.target.closest("[data-gate]");
    if (!card) return;
    if (card.dataset.gate === "gst") {
      gateAnswers.gst = card.dataset.value;
      showGate(gateAnswers.gst === "Yes" ? "turnover" : "sorry");
      return;
    }
    gateAnswers.turnover = card.dataset.value;
    showGate("form");
    form.elements.name.focus({ preventScroll: true });
  });
  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-book]");
    if (!trigger) return;
    event.preventDefault();
    openModal();
  });
  window.openAuditBooking = openModal;
  restoreOtpSession();
  if (new URLSearchParams(window.location.search).get("verify") === "1") openModal();
}
rememberAttribution();

// Thank-you WhatsApp opt-in.
function initializeBlueprintChat() {
  const button = document.getElementById('start-blueprint-chat');
  const status = document.getElementById('blueprint-chat-status');
  if (!button || !status) return;
  const params = new URLSearchParams(location.search);
  let phone = (params.get('phone') || '').replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(phone)) phone = '91' + phone;
  const key = 'bsb:website-message:v2:' + phone;
  const read = () => { try { return localStorage.getItem(key); } catch (_) { return null; } };
  const completed = () => {
    button.disabled = true;
    status.textContent = 'We will reach out through WhatsApp.';
  };
  if (read()) completed();
  button.addEventListener('click', async () => {
    if (button.disabled || read()) return;
    if (!/^[1-9]\d{9,14}$/.test(phone)) {
      status.textContent = 'Your phone number is missing. Please return to the registration form.';
      return;
    }
    button.disabled = true;
    status.textContent = 'We will reach out through WhatsApp.';
    try {
      const response = await fetch('https://busniesslab-server.onrender.com/api/wati/bsb-bot/start', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ phone, name:params.get('name') || '' }), signal:AbortSignal.timeout(60000)
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        if (result.uncertain) {
          try { localStorage.setItem(key, 'unknown'); } catch (_) {}
          completed();
          return;
        }
        throw new Error('Request failed');
      }
      try { localStorage.setItem(key, result.queued ? 'queued' : 'accepted'); } catch (_) {}
      completed();
    } catch (_) {
      status.textContent = 'We could not confirm your request. Please try again.';
      button.disabled = false;
    }
  });
}

// src/_entry.js
if (document.body.classList.contains("ty")) {
  document.getElementById("ty-retry").addEventListener("click", runThankYou);
  initializeBlueprintChat();
  runThankYou();
} else {
  __toESM(require_main());
  initializeLeadForm();
}
