// HTML5's native type="email" validation is looser than it looks — it
// happily accepts "name@blabhalblub" (no TLD at all), which is how an
// obviously fake address got through the subscribe form. This requires a
// dot after the @ with letters after it, catching that case. It's still
// only a format check, not a real deliverability check (confirming an
// inbox actually exists needs the Resend confirmation-email flow, not
// built yet).
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/

export function isValidEmail(value) {
  return EMAIL_RE.test(value)
}
