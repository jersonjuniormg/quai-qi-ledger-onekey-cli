#pragma once

#include <stdbool.h>
#include <stdint.h>
#include <stddef.h>

void apdu_dispatch(const uint8_t *buf, size_t len);
void apdu_complete_pubkey_review(bool confirmed);
void apdu_complete_sign_review(bool confirmed);
