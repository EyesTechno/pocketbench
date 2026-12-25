import { fail } from "./fail.js";
import { toBase64, utf8 } from "./bytes.js";

const forUrl = (bytes) => toBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export default {
  name: { en: "PKCE for OAuth", es: "PKCE para OAuth" },
  about: { en: "Create a code verifier and its challenge, or compute the challenge of yours", es: "Crea un code verifier y su challenge, o calcula el challenge del tuyo" },
  category: "security",
  again: true,
  fields: [{ id: "verifier", type: "text", label: { en: "Your code verifier (optional)", es: "Tu code verifier (opcional)" } }],
  async run({ verifier }) {
    const given = verifier.trim(), text = given || forUrl(crypto.getRandomValues(new Uint8Array(32)));
    if (!/^[\w.~-]{43,128}$/.test(text)) throw fail(`A verifier has 43 to 128 characters: letters, digits and - . _ ~ (this one has ${text.length}).`, `Un verifier tiene entre 43 y 128 caracteres: letras, números y - . _ ~ (este tiene ${text.length}).`);
    const challenge = forUrl(new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(text))));
    return [
      { label: { en: "Code verifier: keep it, and send it when asking for the token", es: "Code verifier: guárdalo y envíalo al pedir el token" }, value: text },
      { label: { en: "Code challenge", es: "Code challenge" }, value: challenge },
      { label: { en: "For the authorization address", es: "Para la dirección de autorización" }, value: `code_challenge=${challenge}&code_challenge_method=S256` },
    ];
  },
};
