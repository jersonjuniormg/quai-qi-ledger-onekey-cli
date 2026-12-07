#include "apdu_handler.h"
#include "globals.h"
#include "qi_crypto.h"
#include "ui.h"
#include "io.h"
#include "os.h"
#include "cx.h"
#include <stdio.h>
#include <string.h>

static uint32_t read_u32_be(const uint8_t *p) {
    return ((uint32_t)p[0] << 24) |
           ((uint32_t)p[1] << 16) |
           ((uint32_t)p[2] << 8)  |
           ((uint32_t)p[3]);
}

static uint16_t read_u16_be(const uint8_t *p) {
    return (uint16_t)(((uint16_t)p[0] << 8) | (uint16_t)p[1]);
}

static uint64_t read_u64_be(const uint8_t *p) {
    return ((uint64_t)read_u32_be(p) << 32) | (uint64_t)read_u32_be(p + 4);
}

static void format_hex(const uint8_t *in, size_t len, char *out) {
    static const char HEX[] = "0123456789abcdef";
    for (size_t i = 0; i < len; i++) {
        out[i * 2]     = HEX[(in[i] >> 4) & 0x0F];
        out[i * 2 + 1] = HEX[in[i] & 0x0F];
    }
    out[len * 2] = '\0';
}

static void format_amount_qits(uint64_t qits, char *out, size_t out_sz) {
    uint64_t whole = qits / 1000ULL;
    uint32_t frac  = (uint32_t)(qits % 1000ULL);
    if (frac == 0) {
        snprintf(out, out_sz, "%u Qi", (unsigned int)whole);
    } else {
        snprintf(out, out_sz, "%u.%03u Qi", (unsigned int)whole, (unsigned int)frac);
    }
}

static void format_hash_preview(const uint8_t hash32[32], char *out) {
    char h1[11], h2[11];
    format_hex(hash32, 4, h1);
    format_hex(hash32 + 28, 4, h2);
    snprintf(out, 24, "0x%s..%s", h1, h2);
}

static bool parse_bip32_path(const uint8_t *data, size_t data_len, size_t *offset,
                             uint32_t out_path[MAX_BIP32_PATH_LEN], uint8_t *out_len) {
    if (*offset >= data_len) return false;
    uint8_t n = data[(*offset)++];
    if (n < 3 || n > MAX_BIP32_PATH_LEN) return false;
    if (*offset + (size_t)n * 4 > data_len) return false;
    for (uint8_t i = 0; i < n; i++) {
        out_path[i] = read_u32_be(data + *offset);
        *offset += 4;
    }
    *out_len = n;
    return qi_validate_bip32_path(out_path, n);
}

static void parse_summary_text(const uint8_t *data, size_t data_len, size_t *offset,
                               char *out, size_t out_sz) {
    out[0] = '\0';
    if (*offset >= data_len) return;
    uint8_t slen = data[(*offset)++];
    if (*offset + slen > data_len) slen = (uint8_t)(data_len - *offset);
    if (slen >= out_sz) slen = (uint8_t)(out_sz - 1);
    size_t w = 0;
    for (uint8_t i = 0; i < slen; i++) {
        uint8_t c = data[(*offset)++];
        if (c >= 0x20 && c <= 0x7E) {
            out[w++] = (char)c;
        }
    }
    out[w] = '\0';
}

// INS 0x01: GET_APP_INFO
static void handle_get_app_info(void) {
    const char *name = "Quai Qi";
    uint8_t nlen = (uint8_t)strlen(name);
    uint8_t resp[32];
    size_t o = 0;
    resp[o++] = MAJOR_VERSION;
    resp[o++] = MINOR_VERSION;
    resp[o++] = PATCH_VERSION;
    resp[o++] = 0x0f; // bit0=BIP47_ECDH, bit1=SCHNORR_MUSIG2, bit2=QUAI_PROTO_SIGN, bit3=FEE_SLIPPAGE_UI
    resp[o++] = nlen;
    memcpy(resp + o, name, nlen);
    o += nlen;
    io_send_response_pointer(resp, o, SW_OK);
}

// INS 0x02: GET_PUBKEY
// P1: 0x00 = silent, 0x01 = display on screen
// P2: 0x00 = pubkey only (33B), 0x01 = pubkey (33B) + chainCode (32B)
static void handle_get_pubkey(uint8_t p1, uint8_t p2, const uint8_t *data, size_t len) {
    if ((p1 != 0x00 && p1 != 0x01) || (p2 != 0x00 && p2 != 0x01)) {
        io_send_sw(SW_WRONG_P1P2);
        return;
    }

    size_t off = 0;
    uint32_t path[MAX_BIP32_PATH_LEN];
    uint8_t path_len = 0;
    if (!parse_bip32_path(data, len, &off, path, &path_len)) {
        io_send_sw(SW_INVALID_DATA);
        return;
    }

    uint8_t pub33[33];
    uint8_t chain32[32];
    cx_err_t err = qi_get_compressed_pubkey(path, path_len, pub33, (p2 == 0x01) ? chain32 : NULL);
    if (err != CX_OK) {
        io_send_sw(SW_CRYPTO_ERROR);
        return;
    }

    if (p1 == 0x00) {
        uint8_t resp[65];
        memcpy(resp, pub33, 33);
        size_t rlen = 33;
        if (p2 == 0x01) {
            memcpy(resp + 33, chain32, 32);
            rlen = 65;
        }
        io_send_response_pointer(resp, rlen, SW_OK);
        return;
    }

    qi_reset_review_ctx();
    G_review_ctx.mode = REVIEW_PUBKEY;
    G_review_ctx.path_len = path_len;
    memcpy(G_review_ctx.path, path, path_len * sizeof(uint32_t));
    G_review_ctx.return_chain_code = (p2 == 0x01);
    format_hex(pub33, 33, G_review_ctx.pubkey_hex);
    snprintf(G_review_ctx.summary, sizeof(G_review_ctx.summary),
             (path[0] == BIP47_PURPOSE) ? "BIP-47 Payment Code" : "BIP-44 Qi Account");
    ui_display_pubkey_review();
}

void apdu_complete_pubkey_review(bool confirmed) {
    if (!confirmed || G_review_ctx.mode != REVIEW_PUBKEY) {
        qi_reset_review_ctx();
        io_send_sw(SW_DENY);
        return;
    }
    uint8_t resp[65];
    cx_err_t err = qi_get_compressed_pubkey(G_review_ctx.path,
                                            G_review_ctx.path_len,
                                            resp,
                                            G_review_ctx.return_chain_code ? (resp + 33) : NULL);
    size_t rlen = G_review_ctx.return_chain_code ? 65 : 33;
    qi_reset_review_ctx();
    if (err != CX_OK) {
        io_send_sw(SW_CRYPTO_ERROR);
        return;
    }
    io_send_response_pointer(resp, rlen, SW_OK);
}

// INS 0x03: BIP47_SHARED_SECRET
// P1: 0x00 = receive (uses m/47'/969'/acct'/index), 0x01 = send (uses m/47'/969'/acct'/0)
// Data: [u32_be account][u32_be index][65B uncompressed counterparty pubkey]
static void handle_bip47_shared_secret(uint8_t p1, const uint8_t *data, size_t len) {
    if (p1 != 0x00 && p1 != 0x01) {
        io_send_sw(SW_WRONG_P1P2);
        return;
    }
    if (len != 4 + 4 + 65) {
        io_send_sw(SW_WRONG_DATA_LENGTH);
        return;
    }
    uint32_t account = read_u32_be(data);
    uint32_t index   = read_u32_be(data + 4);
    const uint8_t *pub65 = data + 8;

    uint8_t s32[32];
    cx_err_t err = qi_bip47_shared_secret(account, index, (p1 == 0x01), pub65, s32);
    if (err != CX_OK) {
        io_send_sw(SW_CRYPTO_ERROR);
        return;
    }
    io_send_response_pointer(s32, 32, SW_OK);
    explicit_bzero(s32, sizeof(s32));
}

// INS 0x04: SIGN_SCHNORR (Single-input BIP-340 Schnorr)
// P1: 0x00 = BIP-44 key, 0x01 = BIP-47 receive key
static void handle_sign_schnorr(uint8_t p1, const uint8_t *data, size_t len) {
    if (p1 != KEY_MODE_BIP44 && p1 != KEY_MODE_BIP47_RECV) {
        io_send_sw(SW_WRONG_P1P2);
        return;
    }
    if (len < 32 + 8) {
        io_send_sw(SW_WRONG_DATA_LENGTH);
        return;
    }

    qi_reset_musig_session();
    qi_reset_review_ctx();
    G_review_ctx.mode = REVIEW_SIGN_SCHNORR;
    G_review_ctx.key_mode = p1;
    G_review_ctx.num_inputs = 1;

    size_t off = 0;
    memcpy(G_review_ctx.tx_hash, data + off, 32);
    off += 32;

    if (p1 == KEY_MODE_BIP44) {
        if (!parse_bip32_path(data, len, &off, G_review_ctx.path, &G_review_ctx.path_len) ||
            G_review_ctx.path[0] != BIP44_PURPOSE) {
            qi_reset_review_ctx();
            io_send_sw(SW_INVALID_DATA);
            return;
        }
    } else {
        if (off + 4 + 4 + 65 > len) {
            qi_reset_review_ctx();
            io_send_sw(SW_WRONG_DATA_LENGTH);
            return;
        }
        G_review_ctx.bip47_account = read_u32_be(data + off); off += 4;
        G_review_ctx.bip47_index   = read_u32_be(data + off); off += 4;
        memcpy(G_review_ctx.counterparty_pub65, data + off, 65); off += 65;
        if (G_review_ctx.counterparty_pub65[0] != 0x04) {
            qi_reset_review_ctx();
            io_send_sw(SW_INVALID_DATA);
            return;
        }
    }

    if (off + 8 > len) {
        qi_reset_review_ctx();
        io_send_sw(SW_WRONG_DATA_LENGTH);
        return;
    }
    G_review_ctx.amount_qits = read_u64_be(data + off);
    off += 8;
    parse_summary_text(data, len, &off, G_review_ctx.summary, sizeof(G_review_ctx.summary));

    format_amount_qits(G_review_ctx.amount_qits, G_review_ctx.amount_str, sizeof(G_review_ctx.amount_str));
    snprintf(G_review_ctx.inputs_str, sizeof(G_review_ctx.inputs_str), "1 (Schnorr)");
    format_hash_preview(G_review_ctx.tx_hash, G_review_ctx.hash_str);

    ui_display_sign_review();
}

// INS 0x05: MUSIG_INIT_SESSION (Multi-input MuSig2 session approval)
// Data: [32B txHash][u16_be num_inputs][u64_be amount_qits][u8 summary_len][summary_ascii]
static void handle_musig_init(const uint8_t *data, size_t len) {
    if (len < 32 + 2 + 8) {
        io_send_sw(SW_WRONG_DATA_LENGTH);
        return;
    }
    uint16_t num_inputs = read_u16_be(data + 32);
    if (num_inputs < 2 || num_inputs > 2000) {
        io_send_sw(SW_INVALID_DATA);
        return;
    }

    qi_reset_musig_session();
    qi_reset_review_ctx();
    G_review_ctx.mode = REVIEW_MUSIG_INIT;
    memcpy(G_review_ctx.tx_hash, data, 32);
    G_review_ctx.num_inputs  = num_inputs;
    G_review_ctx.amount_qits = read_u64_be(data + 34);
    size_t off = 42;
    parse_summary_text(data, len, &off, G_review_ctx.summary, sizeof(G_review_ctx.summary));

    format_amount_qits(G_review_ctx.amount_qits, G_review_ctx.amount_str, sizeof(G_review_ctx.amount_str));
    snprintf(G_review_ctx.inputs_str, sizeof(G_review_ctx.inputs_str), "%u (MuSig2)", (unsigned int)num_inputs);
    format_hash_preview(G_review_ctx.tx_hash, G_review_ctx.hash_str);

    ui_display_sign_review();
}

void apdu_complete_sign_review(bool confirmed) {
    if (!confirmed) {
        qi_reset_musig_session();
        qi_reset_review_ctx();
        io_send_sw(SW_DENY);
        return;
    }

    if (G_review_ctx.mode == REVIEW_SIGN_SCHNORR) {
        uint8_t priv32[32];
        uint8_t sig64[64];
        cx_err_t err = qi_derive_spending_privkey(G_review_ctx.key_mode,
                                                  G_review_ctx.path,
                                                  G_review_ctx.path_len,
                                                  G_review_ctx.bip47_account,
                                                  G_review_ctx.bip47_index,
                                                  G_review_ctx.counterparty_pub65,
                                                  priv32);
        if (err == CX_OK) {
            err = qi_sign_schnorr_bip340(priv32, G_review_ctx.tx_hash, sig64);
        }
        explicit_bzero(priv32, sizeof(priv32));
        qi_reset_review_ctx();
        if (err != CX_OK) {
            io_send_sw(SW_CRYPTO_ERROR);
            return;
        }
        io_send_response_pointer(sig64, 64, SW_OK);
        return;
    }

    if (G_review_ctx.mode == REVIEW_MUSIG_INIT) {
        qi_reset_musig_session();
        cx_rng_no_throw(G_musig_ctx.session_rng, 32);
        memcpy(G_musig_ctx.tx_hash, G_review_ctx.tx_hash, 32);
        G_musig_ctx.num_inputs = G_review_ctx.num_inputs;
        G_musig_ctx.round1_next = 0;
        G_musig_ctx.round2_next = 0;
        G_musig_ctx.challenge_locked = false;
        G_musig_ctx.state = MUSIG_STATE_ROUND1;
        qi_reset_review_ctx();
        io_send_sw(SW_OK);
        return;
    }

    if (G_review_ctx.mode == REVIEW_SIGN_QUAI_PROTO) {
        uint8_t r32[32], s32[32], y_parity = 0;
        cx_err_t err = qi_sign_ecdsa_quai_hash(G_review_ctx.path,
                                               G_review_ctx.path_len,
                                               G_review_ctx.tx_hash,
                                               r32,
                                               s32,
                                               &y_parity);
        uint64_t cid = G_review_ctx.chain_id ? G_review_ctx.chain_id : 9ULL;
        uint8_t resp[65];
        resp[0] = (uint8_t)(((cid * 2ULL) + 35ULL + (uint64_t)y_parity) & 0xFFU);
        memcpy(resp + 1, r32, 32);
        memcpy(resp + 33, s32, 32);
        explicit_bzero(r32, sizeof(r32));
        explicit_bzero(s32, sizeof(s32));
        qi_reset_review_ctx();
        if (err != CX_OK) {
            io_send_sw(SW_CRYPTO_ERROR);
            return;
        }
        io_send_response_pointer(resp, 65, SW_OK);
        explicit_bzero(resp, sizeof(resp));
        return;
    }

    qi_reset_review_ctx();
    io_send_sw(SW_BAD_STATE);
}

// INS 0x06: MUSIG_GEN_NONCE (Round 1 — strict monotonic input_idx 0..num_inputs-1)
// Data: [u16_be input_idx]
// Response: [66B publicNonce: 33B R1 || 33B R2]
static void handle_musig_gen_nonce(const uint8_t *data, size_t len) {
    if (G_musig_ctx.state != MUSIG_STATE_ROUND1) {
        qi_reset_musig_session();
        io_send_sw(SW_BAD_STATE);
        return;
    }
    if (len != 2) {
        qi_reset_musig_session();
        io_send_sw(SW_WRONG_DATA_LENGTH);
        return;
    }
    uint16_t idx = read_u16_be(data);
    if (idx != G_musig_ctx.round1_next || idx >= G_musig_ctx.num_inputs) {
        qi_reset_musig_session();
        io_send_sw(SW_BAD_STATE);
        return;
    }

    uint8_t k1[32], k2[32], pub_nonce[66];
    cx_err_t err = qi_musig_derive_nonce_pair(G_musig_ctx.session_rng,
                                              G_musig_ctx.tx_hash,
                                              idx,
                                              k1,
                                              k2,
                                              pub_nonce);
    explicit_bzero(k1, sizeof(k1));
    explicit_bzero(k2, sizeof(k2));

    if (err != CX_OK) {
        qi_reset_musig_session();
        io_send_sw(SW_CRYPTO_ERROR);
        return;
    }

    G_musig_ctx.round1_next++;
    if (G_musig_ctx.round1_next == G_musig_ctx.num_inputs) {
        G_musig_ctx.state = MUSIG_STATE_ROUND2;
    }
    io_send_response_pointer(pub_nonce, 66, SW_OK);
}

// INS 0x07: MUSIG_PARTIAL_SIGN (Round 2 — strict one-shot monotonic input_idx 0..num_inputs-1)
// P1: 0x00 = BIP-44 key, 0x01 = BIP-47 receive key
// Data: [u16_be input_idx][u8 flags][32B b_coeff][32B e_chal][32B a_coeff][key_descriptor]
// Response: [32B partial_sig s_i]
static void handle_musig_partial_sign(uint8_t p1, const uint8_t *data, size_t len) {
    if (G_musig_ctx.state != MUSIG_STATE_ROUND2) {
        qi_reset_musig_session();
        io_send_sw(SW_BAD_STATE);
        return;
    }
    if (p1 != KEY_MODE_BIP44 && p1 != KEY_MODE_BIP47_RECV) {
        qi_reset_musig_session();
        io_send_sw(SW_WRONG_P1P2);
        return;
    }
    if (len < 2 + 1 + 32 + 32 + 32) {
        qi_reset_musig_session();
        io_send_sw(SW_WRONG_DATA_LENGTH);
        return;
    }

    uint16_t idx   = read_u16_be(data);
    uint8_t  flags = data[2];
    const uint8_t *b_coeff = data + 3;
    const uint8_t *e_chal  = data + 35;
    const uint8_t *a_coeff = data + 67;
    size_t off = 99;

    // Enforce strict one-shot monotonic index (impossible to reuse any nonce!)
    if (idx != G_musig_ctx.round2_next || idx >= G_musig_ctx.num_inputs) {
        qi_reset_musig_session();
        io_send_sw(SW_BAD_STATE);
        return;
    }

    // Lock (flags, b_coeff, e_chal) across all inputs of the same signing session
    if (!G_musig_ctx.challenge_locked) {
        G_musig_ctx.locked_flags = flags;
        memcpy(G_musig_ctx.locked_b_coeff, b_coeff, 32);
        memcpy(G_musig_ctx.locked_e_chal, e_chal, 32);
        G_musig_ctx.challenge_locked = true;
    } else {
        if (flags != G_musig_ctx.locked_flags ||
            memcmp(b_coeff, G_musig_ctx.locked_b_coeff, 32) != 0 ||
            memcmp(e_chal, G_musig_ctx.locked_e_chal, 32) != 0) {
            qi_reset_musig_session();
            io_send_sw(SW_BAD_STATE);
            return;
        }
    }

    uint32_t path[MAX_BIP32_PATH_LEN] = {0};
    uint8_t  path_len = 0;
    uint32_t bip47_acct = 0, bip47_idx = 0;
    const uint8_t *sender_pub65 = NULL;

    if (p1 == KEY_MODE_BIP44) {
        if (!parse_bip32_path(data, len, &off, path, &path_len) || path[0] != BIP44_PURPOSE) {
            qi_reset_musig_session();
            io_send_sw(SW_INVALID_DATA);
            return;
        }
    } else {
        if (off + 4 + 4 + 65 != len) {
            qi_reset_musig_session();
            io_send_sw(SW_WRONG_DATA_LENGTH);
            return;
        }
        bip47_acct   = read_u32_be(data + off); off += 4;
        bip47_idx    = read_u32_be(data + off); off += 4;
        sender_pub65 = data + off;
    }

    uint8_t k1[32], k2[32], priv32[32], partial_sig[32];
    cx_err_t err = qi_musig_derive_nonce_pair(G_musig_ctx.session_rng,
                                              G_musig_ctx.tx_hash,
                                              idx,
                                              k1,
                                              k2,
                                              NULL);
    if (err == CX_OK) {
        err = qi_derive_spending_privkey(p1, path, path_len, bip47_acct, bip47_idx, sender_pub65, priv32);
    }
    if (err == CX_OK) {
        err = qi_musig_partial_sign(k1, k2, priv32, b_coeff, e_chal, a_coeff, flags, partial_sig);
    }

    explicit_bzero(k1, sizeof(k1));
    explicit_bzero(k2, sizeof(k2));
    explicit_bzero(priv32, sizeof(priv32));

    if (err != CX_OK) {
        qi_reset_musig_session();
        io_send_sw(SW_CRYPTO_ERROR);
        return;
    }

    G_musig_ctx.round2_next++;
    if (G_musig_ctx.round2_next == G_musig_ctx.num_inputs) {
        // All inputs signed — wipe ephemeral session_rng immediately!
        qi_reset_musig_session();
    }

    io_send_response_pointer(partial_sig, 32, SW_OK);
}

static bool pb_read_varint(const uint8_t *buf, size_t len, size_t *pos, uint64_t *out) {
    uint64_t res = 0;
    uint8_t shift = 0;
    while (*pos < len) {
        uint8_t b = buf[(*pos)++];
        if (shift >= 64) return false;
        res |= ((uint64_t)(b & 0x7FU)) << shift;
        if ((b & 0x80U) == 0) {
            *out = res;
            return true;
        }
        shift += 7;
    }
    return false;
}

static void format_be_wei_to_quai(const uint8_t *val_be, size_t val_len, char *out, size_t out_sz) {
    if (val_len == 0) {
        snprintf(out, out_sz, "0 QUAI");
        return;
    }
    uint8_t tmp[32];
    memset(tmp, 0, sizeof(tmp));
    if (val_len > sizeof(tmp)) val_len = sizeof(tmp);
    memcpy(tmp + (sizeof(tmp) - val_len), val_be, val_len);

    char digits_rev[80];
    size_t ndigits = 0;
    while (ndigits < sizeof(digits_rev)) {
        bool nonzero = false;
        uint16_t rem = 0;
        for (size_t i = 0; i < sizeof(tmp); i++) {
            uint16_t cur = (uint16_t)((rem << 8) | tmp[i]);
            tmp[i] = (uint8_t)(cur / 10U);
            rem = (uint16_t)(cur % 10U);
            if (tmp[i] != 0) nonzero = true;
        }
        digits_rev[ndigits++] = (char)('0' + rem);
        if (!nonzero) break;
    }
    while (ndigits <= 18 && ndigits < sizeof(digits_rev)) {
        digits_rev[ndigits++] = '0';
    }

    size_t int_digits = (ndigits > 18) ? (ndigits - 18) : 1;
    size_t w = 0;
    for (size_t i = 0; i < int_digits && w + 12 < out_sz; i++) {
        out[w++] = digits_rev[ndigits - 1 - i];
    }

    // Format up to 6 fractional decimals (trimming trailing zeros)
    char frac[7];
    int last_nz = -1;
    for (int f = 0; f < 6; f++) {
        char ch = digits_rev[17 - f];
        frac[f] = ch;
        if (ch != '0') last_nz = f;
    }
    if (last_nz >= 0 && w + (size_t)last_nz + 9 < out_sz) {
        out[w++] = '.';
        for (int f = 0; f <= last_nz; f++) {
            out[w++] = frac[f];
        }
    }
    snprintf(out + w, out_sz - w, " QUAI");
}

static void mul_be_u64(const uint8_t *val_be, size_t val_len, uint64_t factor, uint8_t out_be[32]) {
    memset(out_be, 0, 32);
    if (val_len == 0 || factor == 0) return;
    uint8_t base[32];
    memset(base, 0, sizeof(base));
    if (val_len > sizeof(base)) val_len = sizeof(base);
    memcpy(base + (sizeof(base) - val_len), val_be, val_len);

    // Multiply 256-bit big-endian integer by 64-bit factor using 16-bit factor chunks
    for (int shift = 0; shift < 4; shift++) {
        uint32_t limb = (uint32_t)((factor >> (shift * 16)) & 0xFFFFU);
        if (limb == 0) continue;
        int byte_off = shift * 2;
        uint32_t carry = 0;
        for (int i = 31; i >= byte_off; i--) {
            int out_idx = i - byte_off;
            uint32_t prod = (uint32_t)base[i] * limb + (uint32_t)out_be[out_idx] + carry;
            out_be[out_idx] = (uint8_t)(prod & 0xFFU);
            carry = prod >> 8;
        }
    }
}

static bool parse_quai_protobuf_summary(const uint8_t *buf, size_t len,
                                        bool *has_to, uint8_t to20[20],
                                        uint8_t val_be[32], size_t *val_len,
                                        uint64_t *chain_id_out,
                                        uint64_t *gas_out,
                                        uint8_t gas_price_be[32], size_t *gas_price_len,
                                        bool *has_slippage, uint16_t *slippage_bps_out) {
    *has_to = false;
    *val_len = 0;
    *chain_id_out = 0;
    *gas_out = 0;
    *gas_price_len = 0;
    *has_slippage = false;
    *slippage_bps_out = 0;
    memset(gas_price_be, 0, 32);
    bool has_nonce = false, has_gas = false, has_chain = false, has_gas_price = false;

    size_t pos = 0;
    while (pos < len) {
        uint64_t tag = 0;
        if (!pb_read_varint(buf, len, &pos, &tag)) return false;
        uint32_t field = (uint32_t)(tag >> 3);
        uint8_t wire   = (uint8_t)(tag & 0x07U);

        if (wire == 0) {
            uint64_t v = 0;
            if (!pb_read_varint(buf, len, &pos, &v)) return false;
            if (field == 1 && v != 0) return false; // only Type-0 Protobuf tx
            if (field == 3) has_nonce = true;
            if (field == 5) {
                *gas_out = v;
                has_gas = true;
            }
        } else if (wire == 2) {
            uint64_t flen64 = 0;
            if (!pb_read_varint(buf, len, &pos, &flen64)) return false;
            if (flen64 > len - pos) return false;
            size_t flen = (size_t)flen64;
            const uint8_t *fdat = buf + pos;

            if (field == 2) {
                if (flen == 20) {
                    memcpy(to20, fdat, 20);
                    *has_to = true;
                } else if (flen != 0) {
                    return false;
                }
            } else if (field == 4) {
                if (flen > 32) return false;
                memcpy(val_be, fdat, flen);
                *val_len = flen;
            } else if (field == 6) {
                if (flen == 2) {
                    *slippage_bps_out = (uint16_t)(((uint16_t)fdat[0] << 8) | fdat[1]);
                    *has_slippage = true;
                }
            } else if (field == 7) {
                if (flen == 0 || flen > 8) return false;
                uint64_t cid = 0;
                for (size_t i = 0; i < flen; i++) {
                    cid = (cid << 8) | fdat[i];
                }
                if (cid == 0) return false;
                *chain_id_out = cid;
                has_chain = true;
            } else if (field == 8) {
                if (flen > 32) return false;
                memcpy(gas_price_be, fdat, flen);
                *gas_price_len = flen;
                has_gas_price = true;
            }
            pos += flen;
        } else {
            return false;
        }
    }

    return (pos == len && has_nonce && has_gas && has_chain && has_gas_price);
}

// INS 0x08: SIGN_QUAI_PROTO (Quai EVM/Conversion Protobuf TX on m/44'/994'/..., supports Qi 0x0080..0x00ff addresses)
// P1: 0x00 = first chunk ([path_len][path...][proto...]), 0x80 = continuation chunk ([proto...])
// P2: 0x01 = more chunks follow, 0x00 = final chunk (review & sign)
// Response: [v(1B) || r(32B) || s(32B)]
static void handle_sign_quai_proto(uint8_t p1, uint8_t p2, const uint8_t *data, size_t len) {
    if ((p1 != 0x00 && p1 != 0x80) || (p2 != 0x00 && p2 != 0x01)) {
        qi_reset_review_ctx();
        io_send_sw(SW_WRONG_P1P2);
        return;
    }

    size_t off = 0;
    if (p1 == 0x00) {
        qi_reset_musig_session();
        qi_reset_review_ctx();
        G_review_ctx.mode = REVIEW_SIGN_QUAI_PROTO;
        G_review_ctx.proto_collecting = true;
        G_review_ctx.proto_len = 0;

        if (len < 1 + 3 * 4) {
            qi_reset_review_ctx();
            io_send_sw(SW_WRONG_DATA_LENGTH);
            return;
        }
        uint8_t n = data[off++];
        if (n < 3 || n > MAX_BIP32_PATH_LEN || off + (size_t)n * 4 > len) {
            qi_reset_review_ctx();
            io_send_sw(SW_INVALID_DATA);
            return;
        }
        for (uint8_t i = 0; i < n; i++) {
            G_review_ctx.path[i] = read_u32_be(data + off);
            off += 4;
        }
        G_review_ctx.path_len = n;
        if (!qi_validate_quai_evm_path(G_review_ctx.path, n)) {
            qi_reset_review_ctx();
            io_send_sw(SW_INVALID_DATA);
            return;
        }
    } else {
        if (G_review_ctx.mode != REVIEW_SIGN_QUAI_PROTO || !G_review_ctx.proto_collecting) {
            qi_reset_review_ctx();
            io_send_sw(SW_BAD_STATE);
            return;
        }
    }

    size_t chunk_len = len - off;
    if (chunk_len > QUAI_PROTO_MAX_LEN - G_review_ctx.proto_len) {
        qi_reset_review_ctx();
        io_send_sw(SW_WRONG_DATA_LENGTH);
        return;
    }
    if (chunk_len > 0) {
        memcpy(G_review_ctx.proto_buf + G_review_ctx.proto_len, data + off, chunk_len);
        G_review_ctx.proto_len = (uint16_t)(G_review_ctx.proto_len + chunk_len);
    }

    if (p2 == 0x01) {
        io_send_sw(SW_OK);
        return;
    }

    G_review_ctx.proto_collecting = false;
    if (G_review_ctx.proto_len == 0) {
        qi_reset_review_ctx();
        io_send_sw(SW_INVALID_DATA);
        return;
    }

    bool has_to = false;
    uint8_t to20[20];
    uint8_t val_be[32];
    size_t val_len = 0;
    uint64_t chain_id = 0;
    uint64_t gas_limit = 0;
    uint8_t gas_price_be[32];
    size_t gas_price_len = 0;
    bool has_slippage = false;
    uint16_t slippage_bps = 0;

    if (!parse_quai_protobuf_summary(G_review_ctx.proto_buf,
                                     G_review_ctx.proto_len,
                                     &has_to,
                                     to20,
                                     val_be,
                                     &val_len,
                                     &chain_id,
                                     &gas_limit,
                                     gas_price_be,
                                     &gas_price_len,
                                     &has_slippage,
                                     &slippage_bps)) {
        qi_reset_review_ctx();
        io_send_sw(SW_INVALID_DATA);
        return;
    }

    if (qi_keccak256(G_review_ctx.proto_buf, G_review_ctx.proto_len, G_review_ctx.tx_hash) != CX_OK) {
        qi_reset_review_ctx();
        io_send_sw(SW_CRYPTO_ERROR);
        return;
    }

    G_review_ctx.chain_id = chain_id;
    bool is_qi_dest = (has_to && to20[0] == 0x00 && (to20[1] & 0x80U) != 0);
    snprintf(G_review_ctx.summary, sizeof(G_review_ctx.summary),
             is_qi_dest ? "Convert QUAI -> Qi" : "Sign Quai Proto Tx");
    format_be_wei_to_quai(val_be, val_len, G_review_ctx.amount_str, sizeof(G_review_ctx.amount_str));

    uint8_t max_fee_be[32];
    mul_be_u64(gas_price_be, gas_price_len, gas_limit, max_fee_be);
    format_be_wei_to_quai(max_fee_be, sizeof(max_fee_be), G_review_ctx.max_fee_str, sizeof(G_review_ctx.max_fee_str));

    if (is_qi_dest && has_slippage) {
        snprintf(G_review_ctx.slippage_str, sizeof(G_review_ctx.slippage_str),
                 "%u.%02u%%", (unsigned int)(slippage_bps / 100U), (unsigned int)(slippage_bps % 100U));
    } else {
        G_review_ctx.slippage_str[0] = '\0';
    }
    if (has_to) {
        G_review_ctx.to_addr_str[0] = '0';
        G_review_ctx.to_addr_str[1] = 'x';
        format_hex(to20, 20, G_review_ctx.to_addr_str + 2);
    } else {
        G_review_ctx.to_addr_str[0] = '\0';
    }
    if (chain_id == 9ULL) {
        snprintf(G_review_ctx.chain_str, sizeof(G_review_ctx.chain_str), "Quai Cyprus-1 (9)");
    } else {
        snprintf(G_review_ctx.chain_str, sizeof(G_review_ctx.chain_str), "Chain ID %u", (unsigned int)chain_id);
    }
    format_hash_preview(G_review_ctx.tx_hash, G_review_ctx.hash_str);

    ui_display_quai_proto_review();
}

void apdu_dispatch(const uint8_t *buf, size_t len) {
    if (len < 4) {
        io_send_sw(SW_WRONG_DATA_LENGTH);
        return;
    }
    uint8_t cla = buf[0];
    uint8_t ins = buf[1];
    uint8_t p1  = buf[2];
    uint8_t p2  = buf[3];
    size_t  lc  = (len >= 5) ? buf[4] : 0;

    if (len >= 5 && (5 + lc != len)) {
        io_send_sw(SW_WRONG_DATA_LENGTH);
        return;
    }
    const uint8_t *data = (len > 5) ? (buf + 5) : NULL;

    if (cla != CLA_QI) {
        io_send_sw(SW_CLA_NOT_SUPPORTED);
        return;
    }

    switch (ins) {
        case INS_GET_APP_INFO:
            handle_get_app_info();
            break;
        case INS_GET_PUBKEY:
            handle_get_pubkey(p1, p2, data, lc);
            break;
        case INS_BIP47_SHARED_SECRET:
            handle_bip47_shared_secret(p1, data, lc);
            break;
        case INS_SIGN_SCHNORR:
            handle_sign_schnorr(p1, data, lc);
            break;
        case INS_MUSIG_INIT_SESSION:
            handle_musig_init(data, lc);
            break;
        case INS_MUSIG_GEN_NONCE:
            handle_musig_gen_nonce(data, lc);
            break;
        case INS_MUSIG_PARTIAL_SIGN:
            handle_musig_partial_sign(p1, data, lc);
            break;
        case INS_SIGN_QUAI_PROTO:
            handle_sign_quai_proto(p1, p2, data, lc);
            break;
        default:
            io_send_sw(SW_INS_NOT_SUPPORTED);
            break;
    }
}
