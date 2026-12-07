# Quai Qi — Native Ledger BOLOS Application (m/44'/969' + BIP-47 m/47'/969' + BIP-340 Schnorr + MuSig2)
# Installs side-by-side alongside the existing "Quai" EVM app without modifying it.

ifeq ($(BOLOS_SDK),)
$(error Environment variable BOLOS_SDK is not set)
endif

CURVE_APP_LOAD_PARAMS = secp256k1
PATH_APP_LOAD_PARAMS  = "44'/969'" "47'/969'" "44'/994'"

APPNAME = "Quai Qi"

APPVERSION_M = 1
APPVERSION_N = 2
APPVERSION_P = 0
APPVERSION   = "$(APPVERSION_M).$(APPVERSION_N).$(APPVERSION_P)"

# Icons per target (generated in icons/)
ICON_NANOSP = icons/nanosp_qi.gif
ICON_NANOX  = icons/nanosp_qi.gif
ICON_STAX   = icons/stax_qi.gif
ICON_FLEX   = icons/flex_qi.gif

# Application source files
APP_SOURCE_PATH += src

DEFINES += APPVERSION=\"$(APPVERSION)\"
DEFINES += MAJOR_VERSION=$(APPVERSION_M) MINOR_VERSION=$(APPVERSION_N) PATCH_VERSION=$(APPVERSION_P)

# Enable standard NBGL UI across Nano S Plus, Flex, and Stax
ENABLE_NBGL_FOR_NANO_DEVICES = 1

# Enable BOLOS crypto primitives required for Qi & Quai Protobuf conversions
DEFINES += HAVE_ECC HAVE_ECC_WEIERSTRASS HAVE_SECP256K1_CURVE
DEFINES += HAVE_SHA256 HAVE_SHA3 HAVE_ECDH HAVE_ECSCHNORR HAVE_MATH

# Standard app boilerplate SDK rules
include $(BOLOS_SDK)/Makefile.standard_app
