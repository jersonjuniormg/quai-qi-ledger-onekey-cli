#pragma once

#include <stdbool.h>
#include <stdint.h>
#include <stddef.h>

#define CLA_QI 0xE0

// APDU Instructions
#define INS_GET_APP_INFO        0x01
#define INS_GET_PUBKEY          0x02
#define INS_BIP47_SHARED_SECRET 0x03
#define INS_SIGN_SCHNORR        0x04
#define INS_MUSIG_INIT_SESSION  0x05
#define INS_MUSIG_GEN_NONCE     0x06
#define INS_MUSIG_PARTIAL_SIGN  0x07
#define INS_SIGN_QUAI_PROTO     0x08

// Status Words
#define SW_OK                  0x9000
#define SW_DENY                0x6985
#define SW_WRONG_P1P2          0x6A86
#define SW_WRONG_DATA_LENGTH   0x6A87
#define SW_INS_NOT_SUPPORTED   0x6D00
#define SW_CLA_NOT_SUPPORTED   0x6E00
#define SW_BAD_STATE           0x6982
#define SW_INVALID_DATA        0x6A80
#define SW_CRYPTO_ERROR        0x6F01

// Derivation path constants (hardened)
#define BIP32_HARDENED         0x80000000U
#define BIP44_PURPOSE          (44U | BIP32_HARDENED)
#define BIP47_PURPOSE          (47U | BIP32_HARDENED)
#define QI_COIN_TYPE           (969U | BIP32_HARDENED)
#define QUAI_EVM_COIN_TYPE     (994U | BIP32_HARDENED)
#define MAX_BIP32_PATH_LEN     6
#define QUAI_PROTO_MAX_LEN     512

// Key modes for signing
#define KEY_MODE_BIP44         0x00
#define KEY_MODE_BIP47_RECV    0x01

// MuSig2 session states
typedef enum {
    MUSIG_STATE_IDLE = 0,
    MUSIG_STATE_ROUND1 = 1,
    MUSIG_STATE_ROUND2 = 2
} musig_state_t;

typedef struct {
    musig_state_t state;
    uint8_t       session_rng[32];    // Hardware TRNG ephemeral master secret (wiped on finish/reset)
    uint8_t       tx_hash[32];        // Approved Qi tx keccak256 unsigned hash
    uint16_t      num_inputs;         // Total inputs approved by user
    uint16_t      round1_next;        // Strict monotonic counter for Round 1 nonces
    uint16_t      round2_next;        // Strict monotonic counter for Round 2 partial sigs
    bool          challenge_locked;   // Locks (b_coeff, e_challenge, flags) on first partial sign
    uint8_t       locked_flags;       // bit0=negR, bit1=negQ
    uint8_t       locked_b_coeff[32];
    uint8_t       locked_e_chal[32];
} musig_session_ctx_t;

typedef enum {
    REVIEW_NONE = 0,
    REVIEW_PUBKEY,
    REVIEW_SIGN_SCHNORR,
    REVIEW_MUSIG_INIT,
    REVIEW_SIGN_QUAI_PROTO
} review_mode_t;

typedef struct {
    review_mode_t mode;
    uint8_t       key_mode;
    uint8_t       path_len;
    uint32_t      path[MAX_BIP32_PATH_LEN];
    uint32_t      bip47_account;
    uint32_t      bip47_index;
    uint8_t       counterparty_pub65[65];
    uint8_t       tx_hash[32];
    uint16_t      num_inputs;
    uint64_t      amount_qits;
    uint64_t      chain_id;
    bool          return_chain_code;
    bool          proto_collecting;
    uint16_t      proto_len;
    uint8_t       proto_buf[QUAI_PROTO_MAX_LEN];
    char          summary[36];
    char          amount_str[40];
    char          max_fee_str[40];
    char          slippage_str[24];
    char          inputs_str[20];
    char          to_addr_str[44];
    char          chain_str[24];
    char          hash_str[24];
    char          pubkey_hex[70];
} pending_review_ctx_t;

extern musig_session_ctx_t  G_musig_ctx;
extern pending_review_ctx_t G_review_ctx;

void qi_reset_musig_session(void);
void qi_reset_review_ctx(void);
