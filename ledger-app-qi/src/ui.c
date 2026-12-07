#include "ui.h"
#include "globals.h"
#include "qi_crypto.h"
#include "apdu_handler.h"
#include "os.h"
#include "io.h"
#include "nbgl_use_case.h"
#include "glyphs.h"
#include <string.h>

#ifdef TARGET_NANOS2
#define ICON_APP_HOME C_nanosp_qi
#elif defined(TARGET_STAX)
#define ICON_APP_HOME C_stax_qi
#elif defined(TARGET_FLEX)
#define ICON_APP_HOME C_flex_qi
#else
#define ICON_APP_HOME C_nanosp_qi
#endif

static const char *const INFO_TYPES[] = { "Version", "Coin Types", "Protocols" };
static const char *const INFO_CONTENTS[] = { APPVERSION, "969' Qi / 994' Quai", "BIP47/MuSig2/Proto" };

static const nbgl_contentInfoList_t INFO_LIST = {
    .nbInfos = 3,
    .infoTypes = INFO_TYPES,
    .infoContents = INFO_CONTENTS
};

static nbgl_contentTagValue_t G_review_pairs[7];
static nbgl_contentTagValueList_t G_review_list;

static void app_quit_cb(void) {
    os_sched_exit(-1);
}

void ui_menu_main(void) {
    nbgl_useCaseHomeAndSettings("Quai Qi",
                                &ICON_APP_HOME,
                                "Qi UTXO & Quai Conv.",
                                INIT_HOME_PAGE,
                                NULL,
                                &INFO_LIST,
                                NULL,
                                app_quit_cb);
}

static void on_pubkey_choice(bool confirmed) {
    if (confirmed) {
        apdu_complete_pubkey_review(true);
        nbgl_useCaseReviewStatus(STATUS_TYPE_ADDRESS_VERIFIED, ui_menu_main);
    } else {
        apdu_complete_pubkey_review(false);
        nbgl_useCaseReviewStatus(STATUS_TYPE_ADDRESS_REJECTED, ui_menu_main);
    }
}

void ui_display_pubkey_review(void) {
    nbgl_useCaseAddressReview(G_review_ctx.pubkey_hex,
                              NULL,
                              &ICON_APP_HOME,
                              "Verify Qi Key",
                              G_review_ctx.summary,
                              on_pubkey_choice);
}

static void on_sign_choice(bool confirmed) {
    if (confirmed) {
        apdu_complete_sign_review(true);
        nbgl_useCaseReviewStatus(STATUS_TYPE_TRANSACTION_SIGNED, ui_menu_main);
    } else {
        apdu_complete_sign_review(false);
        nbgl_useCaseReviewStatus(STATUS_TYPE_TRANSACTION_REJECTED, ui_menu_main);
    }
}

void ui_display_sign_review(void) {
    uint8_t n = 0;

    G_review_pairs[n].item = "Action";
    G_review_pairs[n].value = G_review_ctx.summary[0] ? G_review_ctx.summary : "Qi Transaction";
    n++;

    G_review_pairs[n].item = "Amount";
    G_review_pairs[n].value = G_review_ctx.amount_str;
    n++;

    G_review_pairs[n].item = "Inputs";
    G_review_pairs[n].value = G_review_ctx.inputs_str;
    n++;

    G_review_pairs[n].item = "Tx Hash";
    G_review_pairs[n].value = G_review_ctx.hash_str;
    n++;

    G_review_list.nbMaxLinesForValue = 0;
    G_review_list.nbPairs = n;
    G_review_list.pairs = G_review_pairs;

    nbgl_useCaseReview(TYPE_TRANSACTION,
                       &G_review_list,
                       &ICON_APP_HOME,
                       "Review Qi Tx",
                       NULL,
                       "Sign Qi transaction",
                       on_sign_choice);
}

void ui_display_quai_proto_review(void) {
    uint8_t n = 0;

    G_review_pairs[n].item = "Action";
    G_review_pairs[n].value = G_review_ctx.summary[0] ? G_review_ctx.summary : "Quai Proto Tx";
    n++;

    G_review_pairs[n].item = "Amount";
    G_review_pairs[n].value = G_review_ctx.amount_str;
    n++;

    G_review_pairs[n].item = "To";
    G_review_pairs[n].value = G_review_ctx.to_addr_str[0] ? G_review_ctx.to_addr_str : "Contract Creation";
    n++;

    if (G_review_ctx.max_fee_str[0]) {
        G_review_pairs[n].item = "Max Fee";
        G_review_pairs[n].value = G_review_ctx.max_fee_str;
        n++;
    }

    if (G_review_ctx.slippage_str[0]) {
        G_review_pairs[n].item = "Max Slippage";
        G_review_pairs[n].value = G_review_ctx.slippage_str;
        n++;
    }

    G_review_pairs[n].item = "Network";
    G_review_pairs[n].value = G_review_ctx.chain_str;
    n++;

    G_review_pairs[n].item = "Tx Hash";
    G_review_pairs[n].value = G_review_ctx.hash_str;
    n++;

    G_review_list.nbMaxLinesForValue = 0;
    G_review_list.nbPairs = n;
    G_review_list.pairs = G_review_pairs;

    nbgl_useCaseReview(TYPE_TRANSACTION,
                       &G_review_list,
                       &ICON_APP_HOME,
                       "Review Quai Tx",
                       NULL,
                       "Sign Quai conversion",
                       on_sign_choice);
}
