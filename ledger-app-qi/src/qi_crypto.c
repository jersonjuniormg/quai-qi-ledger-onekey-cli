#include "qi_crypto.h"
#include "globals.h"
#include "os.h"
#include "cx.h"
#include "crypto_helpers.h"
#include <string.h>

// secp256k1 group order n (big-endian)
static const uint8_t SECP256K1_N[32] = {
    0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF,
    0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFE,
    0xBA, 0xAE, 0xDC, 0xE6, 0xAF, 0x48, 0xA0, 0x3B,
    0xBF, 0xD2, 0x5E, 0x8C, 0xD0, 0x36, 0x41, 0x41
};

static const uint8_t ZERO_32[32] = {0};

static void compress_pubkey65(const uint8_t pub65[65], uint8_t out33[33]) {
    out33[0] = (pub65[64] & 1U) ? 0x03 : 0x02;
    memcpy(out33 + 1, pub65 + 1, 32);
}

static cx_err_t sha256_once(const uint8_t *in, size_t in_len, uint8_t out32[32]) {
    cx_sha256_t sha;
    cx_sha256_init_no_throw(&sha);
    return cx_hash_no_throw((cx_hash_t *)&sha, CX_LAST, in, in_len, out32, 32);
}

bool qi_validate_bip32_path(const uint32_t *path, size_t path_len) {
    if (path == NULL || path_len < 3 || path_len > MAX_BIP32_PATH_LEN) {
        return false;
    }
    if (path[1] != QI_COIN_TYPE) {
        return false;
    }
    if (path[0] != BIP44_PURPOSE && path[0] != BIP47_PURPOSE) {
        return false;
    }
    // Account (index 2) must be hardened
    if ((path[2] & BIP32_HARDENED) == 0) {
        return false;
    }
    return true;
}

bool qi_validate_quai_evm_path(const uint32_t *path, size_t path_len) {
    if (path == NULL || path_len < 3 || path_len > MAX_BIP32_PATH_LEN) {
        return false;
    }
    if (path[0] != BIP44_PURPOSE || path[1] != QUAI_EVM_COIN_TYPE) {
        return false;
    }
    if ((path[2] & BIP32_HARDENED) == 0) {
        return false;
    }
    return true;
}

cx_err_t qi_keccak256(const uint8_t *in, size_t in_len, uint8_t out32[32]) {
    cx_sha3_t sha3;
    cx_err_t err = cx_keccak_init_no_throw(&sha3, 256);
    if (err != CX_OK) {
        return err;
    }
    return cx_hash_no_throw((cx_hash_t *)&sha3, CX_LAST, in, in_len, out32, 32);
}

cx_err_t qi_sign_ecdsa_quai_hash(const uint32_t *path,
                                   size_t          path_len,
                                   const uint8_t   hash32[32],
                                   uint8_t         r32[32],
                                   uint8_t         s32[32],
                                   uint8_t        *y_parity_out) {
    if (!qi_validate_quai_evm_path(path, path_len) || hash32 == NULL) {
        return CX_INVALID_PARAMETER;
    }
    uint32_t info = 0;
    cx_err_t err = bip32_derive_ecdsa_sign_rs_hash_256(CX_CURVE_256K1,
                                                       path,
                                                       path_len,
                                                       CX_RND_RFC6979 | CX_LAST,
                                                       CX_SHA256,
                                                       hash32,
                                                       32,
                                                       r32,
                                                       s32,
                                                       &info);
    if (err == CX_OK && y_parity_out != NULL) {
        *y_parity_out = (info & CX_ECCINFO_PARITY_ODD) ? 1U : 0U;
    }
    return err;
}

cx_err_t qi_get_compressed_pubkey(const uint32_t *path,
                                  size_t          path_len,
                                  uint8_t         out_pub33[33],
                                  uint8_t        *out_chain32) {
    if (!qi_validate_bip32_path(path, path_len)) {
        return CX_INVALID_PARAMETER;
    }
    uint8_t raw_pub[65];
    cx_err_t err = bip32_derive_get_pubkey_256(CX_CURVE_256K1,
                                               path,
                                               path_len,
                                               raw_pub,
                                               out_chain32,
                                               CX_SHA512);
    if (err != CX_OK) {
        explicit_bzero(raw_pub, sizeof(raw_pub));
        return err;
    }
    compress_pubkey65(raw_pub, out_pub33);
    explicit_bzero(raw_pub, sizeof(raw_pub));
    return CX_OK;
}

cx_err_t qi_bip47_shared_secret(uint32_t       account,
                                uint32_t       index,
                                bool           is_send,
                                const uint8_t  counterparty_pub65[65],
                                uint8_t        out_s32[32]) {
    if (counterparty_pub65 == NULL || counterparty_pub65[0] != 0x04) {
        return CX_INVALID_PARAMETER;
    }

    uint32_t path[4] = {
        BIP47_PURPOSE,
        QI_COIN_TYPE,
        (account & 0x7FFFFFFFU) | BIP32_HARDENED,
        is_send ? 0U : (index & 0x7FFFFFFFU)
    };

    cx_ecfp_256_private_key_t privkey;
    uint8_t ecdh_x[32];
    cx_err_t err;

    memset(&privkey, 0, sizeof(privkey));
    memset(ecdh_x, 0, sizeof(ecdh_x));

    err = bip32_derive_init_privkey_256(CX_CURVE_256K1, path, 4, &privkey, NULL);
    if (err != CX_OK) {
        goto cleanup;
    }

    err = cx_ecdh_no_throw(&privkey, CX_ECDH_X, counterparty_pub65, 65, ecdh_x, sizeof(ecdh_x));
    if (err != CX_OK) {
        goto cleanup;
    }

    err = sha256_once(ecdh_x, sizeof(ecdh_x), out_s32);

cleanup:
    explicit_bzero(&privkey, sizeof(privkey));
    explicit_bzero(ecdh_x, sizeof(ecdh_x));
    return err;
}

cx_err_t qi_derive_spending_privkey(uint8_t        key_mode,
                                    const uint32_t *path,
                                    size_t         path_len,
                                    uint32_t       bip47_account,
                                    uint32_t       bip47_index,
                                    const uint8_t  sender_notif_pub65[65],
                                    uint8_t        out_priv32[32]) {
    cx_ecfp_256_private_key_t privkey;
    uint8_t ecdh_x[32];
    uint8_t s_tweak[32];
    cx_err_t err;

    memset(&privkey, 0, sizeof(privkey));
    memset(ecdh_x, 0, sizeof(ecdh_x));
    memset(s_tweak, 0, sizeof(s_tweak));

    if (key_mode == KEY_MODE_BIP44) {
        if (!qi_validate_bip32_path(path, path_len) || path[0] != BIP44_PURPOSE) {
            return CX_INVALID_PARAMETER;
        }
        err = bip32_derive_init_privkey_256(CX_CURVE_256K1, path, path_len, &privkey, NULL);
        if (err == CX_OK) {
            memcpy(out_priv32, privkey.d, 32);
        }
        goto cleanup;
    }

    if (key_mode == KEY_MODE_BIP47_RECV) {
        if (sender_notif_pub65 == NULL || sender_notif_pub65[0] != 0x04) {
            return CX_INVALID_PARAMETER;
        }
        uint32_t b_path[4] = {
            BIP47_PURPOSE,
            QI_COIN_TYPE,
            (bip47_account & 0x7FFFFFFFU) | BIP32_HARDENED,
            (bip47_index & 0x7FFFFFFFU)
        };
        err = bip32_derive_init_privkey_256(CX_CURVE_256K1, b_path, 4, &privkey, NULL);
        if (err != CX_OK) {
            goto cleanup;
        }
        err = cx_ecdh_no_throw(&privkey, CX_ECDH_X, sender_notif_pub65, 65, ecdh_x, sizeof(ecdh_x));
        if (err != CX_OK) {
            goto cleanup;
        }
        err = sha256_once(ecdh_x, sizeof(ecdh_x), s_tweak);
        if (err != CX_OK) {
            goto cleanup;
        }
        // Validate s_tweak < N and != 0
        int diff = 0;
        err = cx_math_cmp_no_throw(s_tweak, SECP256K1_N, 32, &diff);
        if (err != CX_OK || diff >= 0 || cx_math_is_zero(s_tweak, 32)) {
            err = CX_INVALID_PARAMETER;
            goto cleanup;
        }
        // d = (b + s) mod N
        err = cx_math_addm_no_throw(out_priv32, privkey.d, s_tweak, SECP256K1_N, 32);
        if (err == CX_OK && cx_math_is_zero(out_priv32, 32)) {
            err = CX_INTERNAL_ERROR;
        }
        goto cleanup;
    }

    err = CX_INVALID_PARAMETER;

cleanup:
    explicit_bzero(&privkey, sizeof(privkey));
    explicit_bzero(ecdh_x, sizeof(ecdh_x));
    explicit_bzero(s_tweak, sizeof(s_tweak));
    return err;
}

cx_err_t qi_sign_schnorr_bip340(const uint8_t priv32[32],
                                const uint8_t msg32[32],
                                uint8_t       sig64[64]) {
    cx_ecfp_256_private_key_t pv;
    memset(&pv, 0, sizeof(pv));

    cx_err_t err = cx_ecfp_init_private_key_no_throw(CX_CURVE_256K1, priv32, 32, &pv);
    if (err != CX_OK) {
        goto cleanup;
    }

    // Fill aux random buffer (first 32 bytes) with hardware TRNG for BIP-340
    cx_rng_no_throw(sig64, 32);
    size_t sig_len = 64;
    err = cx_ecschnorr_sign_no_throw(&pv,
                                     CX_ECSCHNORR_BIP0340 | CX_RND_TRNG,
                                     CX_SHA256,
                                     msg32,
                                     32,
                                     sig64,
                                     &sig_len);
    if (err == CX_OK && sig_len != 64) {
        err = CX_INTERNAL_ERROR;
    }

cleanup:
    explicit_bzero(&pv, sizeof(pv));
    return err;
}

static cx_err_t derive_single_musig_k(const char   *tag,
                                      const uint8_t session_rng32[32],
                                      const uint8_t tx_hash32[32],
                                      uint16_t      input_idx,
                                      uint8_t       k_out[32]) {
    uint8_t idx_be[2] = { (uint8_t)(input_idx >> 8), (uint8_t)(input_idx & 0xFF) };
    cx_sha256_t sha;

    for (uint8_t retry = 0; retry < 16; retry++) {
        cx_sha256_init_no_throw(&sha);
        cx_err_t err = cx_hash_no_throw((cx_hash_t *)&sha, 0, (const uint8_t *)tag, strlen(tag), NULL, 0);
        if (err != CX_OK) return err;
        err = cx_hash_no_throw((cx_hash_t *)&sha, 0, session_rng32, 32, NULL, 0);
        if (err != CX_OK) return err;
        err = cx_hash_no_throw((cx_hash_t *)&sha, 0, tx_hash32, 32, NULL, 0);
        if (err != CX_OK) return err;
        err = cx_hash_no_throw((cx_hash_t *)&sha, 0, idx_be, 2, NULL, 0);
        if (err != CX_OK) return err;
        err = cx_hash_no_throw((cx_hash_t *)&sha, CX_LAST, &retry, 1, k_out, 32);
        if (err != CX_OK) return err;

        err = cx_math_modm_no_throw(k_out, 32, SECP256K1_N, 32);
        if (err != CX_OK) return err;
        if (!cx_math_is_zero(k_out, 32)) {
            return CX_OK;
        }
    }
    return CX_INTERNAL_ERROR;
}

static cx_err_t scalar_to_compressed_point(const uint8_t k32[32], uint8_t out33[33]) {
    cx_ecfp_256_private_key_t pv;
    cx_ecfp_256_public_key_t  pu;
    memset(&pv, 0, sizeof(pv));
    memset(&pu, 0, sizeof(pu));

    cx_err_t err = cx_ecfp_init_private_key_no_throw(CX_CURVE_256K1, k32, 32, &pv);
    if (err == CX_OK) {
        err = cx_ecfp_generate_pair_no_throw(CX_CURVE_256K1, &pu, &pv, true);
    }
    if (err == CX_OK) {
        compress_pubkey65(pu.W, out33);
    }
    explicit_bzero(&pv, sizeof(pv));
    explicit_bzero(&pu, sizeof(pu));
    return err;
}

cx_err_t qi_musig_derive_nonce_pair(const uint8_t session_rng32[32],
                                    const uint8_t tx_hash32[32],
                                    uint16_t      input_idx,
                                    uint8_t       k1_out[32],
                                    uint8_t       k2_out[32],
                                    uint8_t      *pub_nonce66_out) {
    cx_err_t err = derive_single_musig_k("QuaiQiMuSigK1", session_rng32, tx_hash32, input_idx, k1_out);
    if (err != CX_OK) return err;

    err = derive_single_musig_k("QuaiQiMuSigK2", session_rng32, tx_hash32, input_idx, k2_out);
    if (err != CX_OK) {
        explicit_bzero(k1_out, 32);
        return err;
    }

    if (pub_nonce66_out != NULL) {
        err = scalar_to_compressed_point(k1_out, pub_nonce66_out);
        if (err != CX_OK) {
            explicit_bzero(k1_out, 32);
            explicit_bzero(k2_out, 32);
            return err;
        }
        err = scalar_to_compressed_point(k2_out, pub_nonce66_out + 33);
        if (err != CX_OK) {
            explicit_bzero(k1_out, 32);
            explicit_bzero(k2_out, 32);
            return err;
        }
    }
    return CX_OK;
}

cx_err_t qi_musig_partial_sign(const uint8_t k1_in[32],
                               const uint8_t k2_in[32],
                               const uint8_t priv32[32],
                               const uint8_t b_coeff[32],
                               const uint8_t e_chal[32],
                               const uint8_t a_coeff[32],
                               uint8_t       flags,
                               uint8_t       out_s32[32]) {
    uint8_t k1[32], k2[32], d[32];
    uint8_t b_mod[32], e_mod[32], a_mod[32];
    uint8_t bk2[32], k1bk2[32], ea[32], ead[32];
    cx_err_t err;

    memcpy(k1, k1_in, 32);
    memcpy(k2, k2_in, 32);
    memcpy(d, priv32, 32);
    memcpy(b_mod, b_coeff, 32);
    memcpy(e_mod, e_chal, 32);
    memcpy(a_mod, a_coeff, 32);

    // Ensure all scalars reduced mod N
    if ((err = cx_math_modm_no_throw(b_mod, 32, SECP256K1_N, 32)) != CX_OK) goto cleanup;
    if ((err = cx_math_modm_no_throw(e_mod, 32, SECP256K1_N, 32)) != CX_OK) goto cleanup;
    if ((err = cx_math_modm_no_throw(a_mod, 32, SECP256K1_N, 32)) != CX_OK) goto cleanup;

    // bit0 = negR (finalNonce has odd Y -> negate k1, k2)
    if (flags & 0x01U) {
        if ((err = cx_math_subm_no_throw(k1, ZERO_32, k1, SECP256K1_N, 32)) != CX_OK) goto cleanup;
        if ((err = cx_math_subm_no_throw(k2, ZERO_32, k2, SECP256K1_N, 32)) != CX_OK) goto cleanup;
    }

    // bit1 = negQ (aggPublicKey has odd Y -> negate d)
    if (flags & 0x02U) {
        if ((err = cx_math_subm_no_throw(d, ZERO_32, d, SECP256K1_N, 32)) != CX_OK) goto cleanup;
    }

    // s = (k1 + b*k2 + e*a*d) mod N
    if ((err = cx_math_multm_no_throw(bk2, b_mod, k2, SECP256K1_N, 32)) != CX_OK) goto cleanup;
    if ((err = cx_math_addm_no_throw(k1bk2, k1, bk2, SECP256K1_N, 32)) != CX_OK) goto cleanup;
    if ((err = cx_math_multm_no_throw(ea, e_mod, a_mod, SECP256K1_N, 32)) != CX_OK) goto cleanup;
    if ((err = cx_math_multm_no_throw(ead, ea, d, SECP256K1_N, 32)) != CX_OK) goto cleanup;
    err = cx_math_addm_no_throw(out_s32, k1bk2, ead, SECP256K1_N, 32);

cleanup:
    explicit_bzero(k1, sizeof(k1));
    explicit_bzero(k2, sizeof(k2));
    explicit_bzero(d, sizeof(d));
    explicit_bzero(bk2, sizeof(bk2));
    explicit_bzero(k1bk2, sizeof(k1bk2));
    explicit_bzero(ea, sizeof(ea));
    explicit_bzero(ead, sizeof(ead));
    return err;
}
