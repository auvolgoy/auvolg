const menuButton = document.querySelector<HTMLButtonElement>(".menu");
const nav = document.querySelector<HTMLElement>("#nav");
const form = document.querySelector<HTMLFormElement>("#contact-form");
// Don't name this `status`: `window.status` is a legacy string property and
// non-minified builds would assign into it instead of creating a local binding.
const formStatus = document.getElementById("form-status");
const audience = document.querySelector<HTMLSelectElement>("#audience");
const year = document.querySelector<HTMLElement>("#year");
const submitButton = form?.querySelector<HTMLButtonElement>("button[type=submit]");

// Public OCI API Gateway endpoint in front of the email relay function.
const CONTACT_ENDPOINT = "https://ia6lsxsa6a3g6i5tckb3t7t7mi.apigateway.eu-stockholm-1.oci.customer-oci.com/contact/send";

// Turnstile adds a hidden `cf-turnstile-response` input to the form. Tokens are
// single-use and expire after five minutes, so reset the widget after each try.
type TurnstileApi = { reset: () => void };
const getTurnstileToken = () =>
  form?.querySelector<HTMLInputElement>('[name="cf-turnstile-response"]')?.value.trim() ?? "";
const resetTurnstile = () => {
  try {
    (window as Window & { turnstile?: TurnstileApi }).turnstile?.reset();
  } catch {
    // The widget may not have loaded, in which case there is no token to reset.
  }
};

menuButton?.addEventListener("click", () => {
  const open = menuButton.getAttribute("aria-expanded") === "true";
  menuButton.setAttribute("aria-expanded", String(!open));
  nav?.classList.toggle("is-open", !open);
});
nav?.querySelectorAll<HTMLAnchorElement>("a").forEach(link => link.addEventListener("click", () => {
  nav.classList.remove("is-open");
  menuButton?.setAttribute("aria-expanded", "false");
}));
document.querySelectorAll<HTMLAnchorElement>("a[data-audience]").forEach(link => link.addEventListener("click", () => {
  if (audience) audience.value = link.dataset.audience === "ettevõte" ? "business" : "individual";
}));
if (year) year.textContent = String(new Date().getFullYear());

// Only block resubmits while a request is in flight. After that the user can
// send again (for example with edits), without losing the entered values.
const setBusy = (busy: boolean) => {
  if (submitButton) submitButton.disabled = busy;
  form?.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")
    .forEach(el => { el.disabled = busy; });
};

form?.addEventListener("submit", async event => {
  event.preventDefault();
  if (!formStatus) return;
  formStatus.classList.remove("success");
  if (!form.reportValidity()) {
    formStatus.textContent = "Palun täida nõutud väljad ja anna andmete kasutamiseks nõusolek.";
    return;
  }

  const token = getTurnstileToken();
  if (!token) {
    formStatus.textContent = "Palun oota turvakontrolli lõpuni ja proovi uuesti.";
    return;
  }

  const data = new FormData(form);
  const audienceValue = String(data.get("audience") ?? "");
  const audienceLabel = audience?.selectedOptions[0]?.textContent?.trim() ?? audienceValue;
  const interest = String(data.get("interest") ?? "");
  const name = String(data.get("name") ?? "").trim();
  const email = String(data.get("email") ?? "").trim();
  const message = String(data.get("message") ?? "").trim();

  // The relay accepts only contact/subject/message, so keep the other form
  // fields in the body and use the enquiry topic as the subject.
  const payload = {
    contact: email,
    subject: `Auvõlg: ${interest}`,
    message: [
      `Nimi: ${name}`,
      `Olen: ${audienceLabel}`,
      `Mind huvitab: ${interest}`,
      ...(message ? ["", message] : []),
    ].join("\n"),
  };

  setBusy(true);
  formStatus.textContent = "Saadan kirja…";

  try {
    // Abort if the relay hangs; nginx/mailer timeouts complement this.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35_000);
    const response = await fetch(CONTACT_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cf-Turnstile-Response": token,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (response.ok) {
      formStatus.textContent = "Kiri on saadetud. Vastame esimesel võimalusel. Vajadusel saad teksti muuta ja uuesti saata.";
      formStatus.classList.add("success");
    } else {
      const err = (await response.json().catch(() => ({}))) as { error?: string };
      const messages: Record<number, string> = {
        400: "Palun kontrolli sisestatud andmeid.",
        403: "Turvakontroll ebaõnnestus. Proovi uuesti.",
        429: "Liiga palju päringuid lühikese aja jooksul. Proovi hiljem uuesti.",
        502: "Kirja saatmine ebaõnnestus. Proovi mõne minuti pärast või kirjuta otse e-postile.",
        503: "Server on hetkel kättesaamatu. Proovi mõne minuti pärast uuesti.",
      };
      formStatus.textContent = messages[response.status] ?? "Midagi läks valesti. Proovi hiljem uuesti.";
      if (err.error === "consent_required") formStatus.textContent = "Palun anna andmete kasutamiseks nõusolek.";
    }
  } catch {
    formStatus.textContent = "Võrguvea. Kontrolli ühendust ja proovi uuesti.";
  } finally {
    resetTurnstile();
    setBusy(false);
  }
});
