import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  sign,
  type KeyObject,
} from 'node:crypto';

/**
 * A passkey in software, so tests run the real WebAuthn verification: ES256,
 * no attestation, the way a browser would answer.
 */

type Cbor = number | string | Uint8Array | Map<number | string, Cbor>;

function head(major: number, value: number): Buffer {
  if (value < 24) return Buffer.from([(major << 5) | value]);
  if (value < 256) return Buffer.from([(major << 5) | 24, value]);
  return Buffer.from([(major << 5) | 25, value >> 8, value & 0xff]);
}

function cbor(value: Cbor): Buffer {
  if (typeof value === 'number') {
    return value >= 0 ? head(0, value) : head(1, -1 - value);
  }
  if (typeof value === 'string') {
    const bytes = Buffer.from(value);
    return Buffer.concat([head(3, bytes.length), bytes]);
  }
  if (value instanceof Uint8Array) {
    return Buffer.concat([head(2, value.length), value]);
  }
  return Buffer.concat([
    head(5, value.size),
    ...[...value].flatMap(([k, v]) => [cbor(k), cbor(v)]),
  ]);
}

const sha256 = (data: string | Buffer) =>
  createHash('sha256').update(data).digest();
const b64 = (data: Buffer) => data.toString('base64url');

interface Ceremony {
  /** Where the browser says it is; a phishing page would differ. */
  origin?: string;
  /** Whether the device checked the person (PIN, fingerprint). */
  userVerified?: boolean;
}

export class SoftwarePasskey {
  private readonly id = randomBytes(32);
  private readonly privateKey: KeyObject;
  private readonly publicKey: KeyObject;
  private counter = 0;

  constructor(private readonly origin = 'http://localhost:3000') {
    const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    this.privateKey = pair.privateKey;
    this.publicKey = pair.publicKey;
  }

  /** Answers registration options, as `startRegistration` would. */
  register(options: string, ceremony: Ceremony = {}): string {
    const { challenge, rp } = JSON.parse(options) as {
      challenge: string;
      rp: { id: string };
    };
    const jwk = this.publicKey.export({ format: 'jwk' });
    const cose = cbor(
      new Map<number, Cbor>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, Buffer.from(jwk.x!, 'base64url')],
        [-3, Buffer.from(jwk.y!, 'base64url')],
      ]),
    );
    const length = Buffer.alloc(2);
    length.writeUInt16BE(this.id.length);
    const authData = Buffer.concat([
      this.authData(rp.id, 0x40, ceremony),
      Buffer.alloc(16),
      length,
      this.id,
      cose,
    ]);
    return JSON.stringify({
      id: b64(this.id),
      rawId: b64(this.id),
      type: 'public-key',
      clientExtensionResults: {},
      response: {
        clientDataJSON: b64(
          this.clientData('webauthn.create', challenge, ceremony),
        ),
        attestationObject: b64(
          cbor(
            new Map<string, Cbor>([
              ['fmt', 'none'],
              ['attStmt', new Map()],
              ['authData', authData],
            ]),
          ),
        ),
        transports: ['internal'],
      },
    });
  }

  /** Signs authentication options, as `startAuthentication` would. */
  sign(options: string, ceremony: Ceremony = {}): string {
    const { challenge, rpId } = JSON.parse(options) as {
      challenge: string;
      rpId: string;
    };
    this.counter++;
    const authData = this.authData(rpId, 0, ceremony);
    const clientData = this.clientData('webauthn.get', challenge, ceremony);
    return JSON.stringify({
      id: b64(this.id),
      rawId: b64(this.id),
      type: 'public-key',
      clientExtensionResults: {},
      response: {
        clientDataJSON: b64(clientData),
        authenticatorData: b64(authData),
        signature: b64(
          sign(
            'sha256',
            Buffer.concat([authData, sha256(clientData)]),
            this.privateKey,
          ),
        ),
      },
    });
  }

  private authData(rpId: string, extra: number, ceremony: Ceremony): Buffer {
    const counter = Buffer.alloc(4);
    counter.writeUInt32BE(this.counter);
    // User present, and verified unless the test says otherwise.
    const flags = 0x01 | (ceremony.userVerified === false ? 0 : 0x04) | extra;
    return Buffer.concat([sha256(rpId), Buffer.from([flags]), counter]);
  }

  private clientData(
    type: string,
    challenge: string,
    ceremony: Ceremony,
  ): Buffer {
    return Buffer.from(
      JSON.stringify({
        type,
        challenge,
        origin: ceremony.origin ?? this.origin,
        crossOrigin: false,
      }),
    );
  }
}
