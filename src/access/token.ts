const encoder = new TextEncoder();

export const ACCESS_COOKIE_NAME = "unready_beta_access";
const ACCESS_TOKEN_PAYLOAD = "unready-beta-v1";

type AccessEnvironment = Record<string, string | undefined>;

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

async function hmac(value: string, secret: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}

export function requiresBetaAccess(environment: AccessEnvironment = process.env): boolean {
  return environment.NODE_ENV === "production" || Boolean(environment.UNREADY_BETA_CODE);
}

export function hasBetaAccessConfiguration(environment: AccessEnvironment = process.env): boolean {
  return Boolean(environment.UNREADY_BETA_CODE && environment.UNREADY_ACCESS_SECRET);
}

export async function createAccessToken(secret: string): Promise<string> {
  return base64Url(await hmac(ACCESS_TOKEN_PAYLOAD, secret));
}

export async function hasValidAccessToken(token: string | undefined, secret: string | undefined): Promise<boolean> {
  if (!token || !secret) return false;
  return token === await createAccessToken(secret);
}

export async function hasValidInviteCode(code: string, environment: AccessEnvironment = process.env): Promise<boolean> {
  const expectedCode = environment.UNREADY_BETA_CODE;
  const secret = environment.UNREADY_ACCESS_SECRET;
  if (!expectedCode || !secret) return false;
  const actualSignature = await hmac(code, secret);
  const expectedSignature = await hmac(expectedCode, secret);
  if (actualSignature.length !== expectedSignature.length) return false;
  let different = 0;
  for (let index = 0; index < actualSignature.length; index += 1) {
    different |= actualSignature[index]! ^ expectedSignature[index]!;
  }
  return different === 0;
}
