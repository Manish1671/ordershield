import type { AddressInput } from "@ordershield/shared";
import { rupees } from "./format";

export type Language = "en" | "hi";

const LOCALE: Record<Language, string> = { en: "en-IN", hi: "hi-IN" };

const when = (language: Language) => (iso: string) =>
  new Date(iso).toLocaleString(LOCALE[language], {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

type FieldText = Record<keyof AddressInput, { label: string; example?: string }>;

const en = {
  when: when("en"),
  checkedBy: (brand?: string) => `Checked by OrderShield${brand ? ` for ${brand}` : ""}`,
  loading: "Loading your order",
  cannotOpen: "We can't open this order",
  unknownLink:
    "This link is not one of ours, or part of it is missing. Open it again from the message you received.",
  tryAgain: "Try again",
  offline: "Could not reach the server. Please try again.",
  failed: (status: number) => `Something went wrong (${status}). Please try again.`,

  fixTitle: "Help us find your door",
  fixText: (order: string) =>
    `Your address for order ${order} is missing details the courier needs.`,
  editTitle: "Change your address",
  orderLine: (order: string, paise: number) => `Order ${order}, ${rupees(paise)}`,
  checkTitle: "Is this order right?",
  checkText: "Confirm it and we will get it on its way to you.",
  savedTitle: "Address saved. How will you pay?",
  savedText: "Choose one and your order is confirmed.",

  confirm: "Yes, confirm my order",
  confirmCod: "Yes, I will pay on delivery",
  confirmCodInstead: (paise: number) => `Confirm and pay ${rupees(paise)} at the door`,
  notWanted: "I don't want this order",
  worksUntil: (time: string) => `This link works until ${time}`,

  cancelTitle: "Cancel this order?",
  cancelText: (order: string, paise: number) =>
    `Order ${order}, ${rupees(paise)}. It will not be shipped.`,
  cancelReason: "Tell the store why (optional)",
  cancelYes: "Yes, cancel my order",
  cancelNo: "No, keep it",

  yourOrder: "Your order",
  placed: (order: string, time: string) => `Order ${order}, placed ${time}`,
  discount: "Discount for paying online",
  payOnDelivery: "Pay on delivery",
  paidOnline: "Paid online",
  change: "Change",

  addressComplete: "This address looks complete.",
  saveAddress: "Save address",
  saveAndConfirm: "Save and confirm my order",
  goBack: "Go back",
  example: (text: string) => `e.g. ${text}`,
  fields: {
    name: { label: "Full name" },
    line1: { label: "House or flat number, building", example: "Flat 302, Shanti Residency" },
    line2: { label: "Street, area or locality", example: "Lane 4, Koregaon Park" },
    landmark: { label: "Landmark", example: "Opposite HDFC Bank" },
    pincode: { label: "PIN code" },
    city: { label: "City" },
    state: { label: "State" },
  } as FieldText,
  /** Suggestions come from the risk service in English. */
  issue: (_code: string, suggestion: string) => suggestion,

  payAndSave: (paise: number) => `Pay online and save ${rupees(paise)}`,
  payNow: (paise: number) => `Pay ${rupees(paise)} now`,
  opening: "Opening checkout…",
  payFailed: "Payment failed. You can try again or pay on delivery.",

  stamp: { PAID: "Paid", CONFIRMED: "Confirmed", ADDRESS_UPDATED: "Confirmed" } as Record<
    string,
    string
  >,
  paidTitle: "Paid. You're all set",
  paidText: "Your order is confirmed. There is nothing to pay at the door.",
  addressTitle: "Thanks, address saved",
  addressText: "Your order is confirmed and will go to the address below.",
  cancelledTitle: "Order cancelled",
  cancelledCod: "It will not be shipped, and there is nothing to pay.",
  cancelledPrepaid: "It will not be shipped. Contact the store about your payment.",
  expiredTitle: "This link has expired",
  expiredText: "Contact the store if you still want this order.",
  confirmedTitle: "Thanks, order confirmed",
  confirmedCod: (paise: number) =>
    `It will ship soon. Keep ${rupees(paise)} ready for the courier.`,
  confirmedPrepaid: "It will ship soon.",
};

export type CustomerText = typeof en;

const HINDI_ISSUES: Record<string, string> = {
  PLACEHOLDER: "पूरा पता लिखें: मकान या फ़्लैट नंबर, बिल्डिंग, गली और इलाका।",
  TOO_SHORT: "बिल्डिंग का नाम, गली और इलाका भी लिखें।",
  NO_HOUSE_NUMBER: "मकान, फ़्लैट या प्लॉट नंबर लिखें।",
  LANDMARK_ONLY: "लैंडमार्क रहने दें, पर मकान नंबर और गली भी लिखें।",
  HINGLISH_DIRECTIONS: "कोई जानी-मानी जगह या गली का नाम लिखें।",
  NO_LOCALITY: "अपना इलाका लिखें (जैसे सेक्टर, कॉलोनी, नगर)।",
  PINCODE_STATE_MISMATCH: "पिन कोड जाँचें: यह आपके राज्य से मेल नहीं खाता।",
};

const hi: CustomerText = {
  when: when("hi"),
  checkedBy: (brand) =>
    brand ? `${brand} के लिए OrderShield द्वारा जाँचा गया` : "OrderShield द्वारा जाँचा गया",
  loading: "आपका ऑर्डर खुल रहा है",
  cannotOpen: "यह ऑर्डर नहीं खुल सका",
  unknownLink: "यह लिंक सही नहीं है या अधूरा है। अपने मैसेज से इसे दोबारा खोलें।",
  tryAgain: "फिर से कोशिश करें",
  offline: "सर्वर से संपर्क नहीं हो सका। फिर से कोशिश करें।",
  failed: (status) => `कुछ गड़बड़ हो गई (${status})। फिर से कोशिश करें।`,

  fixTitle: "आपके घर तक पहुँचने में मदद करें",
  fixText: (order) => `ऑर्डर ${order} के पते में कूरियर के लिए ज़रूरी जानकारी कम है।`,
  editTitle: "अपना पता बदलें",
  orderLine: (order, paise) => `ऑर्डर ${order}, ${rupees(paise)}`,
  checkTitle: "क्या यह ऑर्डर सही है?",
  checkText: "पुष्टि करें, और हम इसे आपके पास भेज देंगे।",
  savedTitle: "पता सेव हो गया। भुगतान कैसे करेंगे?",
  savedText: "एक विकल्प चुनें, और आपका ऑर्डर पक्का हो जाएगा।",

  confirm: "हाँ, मेरा ऑर्डर पक्का करें",
  confirmCod: "हाँ, डिलीवरी पर भुगतान करना है",
  confirmCodInstead: (paise) => `पक्का करें, ${rupees(paise)} डिलीवरी पर दें`,
  notWanted: "मुझे यह ऑर्डर नहीं चाहिए",
  worksUntil: (time) => `यह लिंक ${time} तक चलेगा`,

  cancelTitle: "यह ऑर्डर रद्द करें?",
  cancelText: (order, paise) => `ऑर्डर ${order}, ${rupees(paise)}। यह नहीं भेजा जाएगा।`,
  cancelReason: "स्टोर को कारण बताएँ (ज़रूरी नहीं)",
  cancelYes: "हाँ, मेरा ऑर्डर रद्द करें",
  cancelNo: "नहीं, रहने दें",

  yourOrder: "आपका ऑर्डर",
  placed: (order, time) => `ऑर्डर ${order}, ${time}`,
  discount: "ऑनलाइन भुगतान पर छूट",
  payOnDelivery: "डिलीवरी पर भुगतान",
  paidOnline: "ऑनलाइन भुगतान हो चुका",
  change: "बदलें",

  addressComplete: "यह पता पूरा लगता है।",
  saveAddress: "पता सेव करें",
  saveAndConfirm: "सेव करें और ऑर्डर पक्का करें",
  goBack: "वापस जाएँ",
  example: (text) => `जैसे ${text}`,
  fields: {
    name: { label: "पूरा नाम" },
    line1: { label: "मकान या फ़्लैट नंबर, बिल्डिंग", example: "फ़्लैट 302, शांति रेज़िडेंसी" },
    line2: { label: "गली, इलाका या मोहल्ला", example: "लेन 4, कोरेगाँव पार्क" },
    landmark: { label: "लैंडमार्क", example: "HDFC बैंक के सामने" },
    pincode: { label: "पिन कोड" },
    city: { label: "शहर" },
    state: { label: "राज्य" },
  },
  issue: (code, suggestion) => HINDI_ISSUES[code] ?? suggestion,

  payAndSave: (paise) => `ऑनलाइन भुगतान करें, ${rupees(paise)} बचाएँ`,
  payNow: (paise) => `अभी ${rupees(paise)} दें`,
  opening: "भुगतान पेज खुल रहा है…",
  payFailed: "भुगतान नहीं हुआ। फिर से कोशिश करें या डिलीवरी पर भुगतान करें।",

  stamp: { PAID: "भुगतान हुआ", CONFIRMED: "पक्का", ADDRESS_UPDATED: "पक्का" },
  paidTitle: "भुगतान हो गया",
  paidText: "आपका ऑर्डर पक्का है। दरवाज़े पर कुछ नहीं देना है।",
  addressTitle: "धन्यवाद, पता सेव हो गया",
  addressText: "आपका ऑर्डर पक्का है और नीचे दिए पते पर आएगा।",
  cancelledTitle: "ऑर्डर रद्द हो गया",
  cancelledCod: "यह नहीं भेजा जाएगा, और आपको कुछ नहीं देना है।",
  cancelledPrepaid: "यह नहीं भेजा जाएगा। अपने भुगतान के लिए स्टोर से संपर्क करें।",
  expiredTitle: "इस लिंक का समय खत्म हो गया",
  expiredText: "अगर आपको यह ऑर्डर चाहिए, तो स्टोर से संपर्क करें।",
  confirmedTitle: "धन्यवाद, ऑर्डर पक्का हो गया",
  confirmedCod: (paise) => `यह जल्द भेजा जाएगा। कूरियर के लिए ${rupees(paise)} तैयार रखें।`,
  confirmedPrepaid: "यह जल्द भेजा जाएगा।",
};

export const CUSTOMER_TEXT: Record<Language, CustomerText> = { en, hi };
