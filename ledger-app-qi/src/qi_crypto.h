#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include "cx.h"

bool qi_validate_bip32_path(const uint32_t *path, size_t path_len);
bool qi_validate_quai_evm_path(const uint32_t *path, size_t path_len);

cx_err_t qi_keccak256(const uint8_t *in, size_t in_len, uint8_t out32[32]);

cx_err_t qi_sign_ecdsa_quai_hash(const uint32_t *path,
                                   size_t          path_len,
                                   const uint8_t   hash32[32],
                                   uint8_t         r32[32],
                                   uint8_t         s32[32],
                                   uint8_t        *y_parity_out);

cx_err_t qi_get_compressed_pubkey(const uint32_t *path,
                                  size_t          path_len,
                                  uint8_t         out_pub33[33],
                                  uint8_t        *out_chain32);

cx_err_t qi_bip47_shared_secret(uint32_t       account,
                                uint32_t       index,
                                bool           is_send,
                                const uint8_t  counterparty_pub65[65],
                                uint8_t        out_s32[32]);

cx_err_t qi_derive_spending_privkey(uint8_t        key_mode,
                                    const uint32_t *path,
                                    size_t         path_len,
                                    uint32_t       bip47_account,
                                    uint32_t       bip47_index,
                                    const uint8_t  sender_notif_pub65[65],
                                    uint8_t        out_priv32[32]);

cx_err_t qi_sign_schnorr_bip340(const uint8_t priv32[32],
                                const uint8_t msg32[32],
                                uint8_t       sig64[64]);

cx_err_t qi_musig_derive_nonce_pair(const uint8_t session_rng32[32],
                                    const uint8_t tx_hash32[32],
                                    uint16_t      input_idx,
                                    uint8_t       k1_out[32],
                                    uint8_t       k2_out[32],
                                    uint8_t      *pub_nonce66_out);

cx_err_t qi_musig_partial_sign(const uint8_t k1_in[32],
                               const uint8_t k2_in[32],
                               const uint8_t priv32[32],
                               const uint8_t b_coeff[32],
                               const uint8_t e_chal[32],
                               const uint8_t a_coeff[32],
                               uint8_t       flags,
                               uint8_t       out_s32[32]);
