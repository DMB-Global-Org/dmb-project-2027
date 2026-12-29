import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { gql } from "@/lib/graphql/client";
import { SECOND_FACTOR_PASSKEY_OPTIONS_MUTATION } from "@/lib/graphql/operations";
import type { PasskeyProof, PasskeyRequest } from "@/lib/graphql/types";

/** Lets a key of this site answer the request (decision 126). */
export async function signWithPasskey(request: PasskeyRequest): Promise<PasskeyProof> {
  const response = await startAuthentication({ optionsJSON: JSON.parse(request.options) });
  return { token: request.token, response: JSON.stringify(response) };
}

/** Creates a key on the device; the answer goes back with the request's token. */
export async function createPasskey(request: PasskeyRequest): Promise<PasskeyProof> {
  const response = await startRegistration({ optionsJSON: JSON.parse(request.options) });
  return { token: request.token, response: JSON.stringify(response) };
}

/**
 * Tells the password manager that these keys no longer work, so it can drop
 * them. Not every browser can; then nothing happens.
 */
export async function signalRemovedPasskeys(rpId: string, credentialIds: string[]) {
  const api = globalThis.PublicKeyCredential as unknown as
    | { signalUnknownCredential?: (options: { rpId: string; credentialId: string }) => Promise<void> }
    | undefined;
  await Promise.all(
    credentialIds.map((credentialId) =>
      api?.signalUnknownCredential?.({ rpId, credentialId }).catch(() => {}),
    ),
  );
}

/** A passkey's answer to a pending second step. */
export async function passkeyForStep(token: string): Promise<PasskeyProof> {
  const { secondFactorPasskeyOptions } = await gql<{
    secondFactorPasskeyOptions: PasskeyRequest;
  }>(SECOND_FACTOR_PASSKEY_OPTIONS_MUTATION, { token });
  return signWithPasskey(secondFactorPasskeyOptions);
}
