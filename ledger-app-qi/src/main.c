#include "globals.h"
#include "apdu_handler.h"
#include "ui.h"
#include "io.h"
#include "os.h"
#include <string.h>

musig_session_ctx_t  G_musig_ctx;
pending_review_ctx_t G_review_ctx;

void qi_reset_musig_session(void) {
    explicit_bzero(&G_musig_ctx, sizeof(G_musig_ctx));
    G_musig_ctx.state = MUSIG_STATE_IDLE;
}

void qi_reset_review_ctx(void) {
    explicit_bzero(&G_review_ctx, sizeof(G_review_ctx));
    G_review_ctx.mode = REVIEW_NONE;
}

void app_main(void) {
    qi_reset_musig_session();
    qi_reset_review_ctx();

    io_init();
    ui_menu_main();

    for (;;) {
        int input_len = io_recv_command();
        if (input_len < 0) {
            return;
        }
        apdu_dispatch(G_io_apdu_buffer, (size_t)input_len);
    }
}
