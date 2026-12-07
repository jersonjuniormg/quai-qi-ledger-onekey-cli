#!/usr/bin/env python3
"""End-to-end cryptographic test of compiled Quai Qi Ledger app on Speculos."""
import json
import struct
import time
import urllib.request
import hashlib

SPECULOS_URL = "http://127.0.0.1:5000"

def api_post(path, payload):
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        f"{SPECULOS_URL}{path}",
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))

def api_get(path):
    with urllib.request.urlopen(f"{SPECULOS_URL}{path}", timeout=10) as resp:
        return json.loads(resp.read().decode("utf-8"))

def send_apdu(cla, ins, p1, p2, data=b""):
    apdu = bytes([cla, ins, p1, p2, len(data)]) + data
    res = api_post("/apdu", {"data": apdu.hex()})
    raw = bytes.fromhex(res["data"])
    sw = (raw[-2] << 8) | raw[-1]
    return raw[:-2], sw

def encode_path(comps):
    out = bytes([len(comps)])
    for c in comps:
        out += struct.pack(">I", c)
    return out

def wait_for_speculos():
    for _ in range(40):
        try:
            api_get("/events")
            return
        except Exception:
            time.sleep(0.25)
    raise RuntimeError("Speculos API did not start in time")

def approve_nbgl_review_in_bg(seen_texts=None):
    """Click right button through NBGL review pages until confirmation completes."""
    import threading
    base_len = len(api_get("/events").get("events", []))
    stop_evt = threading.Event()
    def worker():
        time.sleep(0.5)
        for _ in range(24):
            if stop_evt.is_set():
                break
            api_post("/button/right", {"action": "press-and-release"})
            time.sleep(0.22)
            ev = api_get("/events")
            fresh = [e.get("text", "") for e in ev.get("events", [])[base_len:]]
            if seen_texts is not None:
                seen_texts.clear()
                seen_texts.extend(fresh)
            texts = " ".join(fresh[-6:])
            if any(k in texts for k in ("Hold to sign", "Sign", "Approve", "Verify", "Confirm")):
                api_post("/button/both", {"action": "press-and-release"})
                time.sleep(0.25)
    t = threading.Thread(target=worker, daemon=True)
    t._stop_evt = stop_evt
    t.start()
    return t

def main():
    wait_for_speculos()
    results = {}

    # 1. INS 0x01: GET_APP_INFO
    data, sw = send_apdu(0xE0, 0x01, 0x00, 0x00)
    assert sw == 0x9000, f"GET_APP_INFO failed: {hex(sw)}"
    nlen = data[4]
    name = data[5:5+nlen].decode("ascii")
    print(f"[PASS] GET_APP_INFO: {name} v{data[0]}.{data[1]}.{data[2]} flags=0x{data[3]:02x}")
    assert name == "Quai Qi"

    # 2. INS 0x02: GET_PUBKEY m/44'/969'/0' and m/47'/969'/0'
    H = 0x80000000
    p44, sw = send_apdu(0xE0, 0x02, 0x00, 0x01, encode_path([44|H, 969|H, 0|H]))
    assert sw == 0x9000 and len(p44) == 65, f"GET_PUBKEY 44'/969'/0' failed: {hex(sw)}"
    results["bip44_pub33"] = p44[:33].hex()
    results["bip44_chain32"] = p44[33:65].hex()
    print(f"[PASS] GET_PUBKEY m/44'/969'/0': pub={results['bip44_pub33'][:18]}...")

    p47, sw = send_apdu(0xE0, 0x02, 0x00, 0x01, encode_path([47|H, 969|H, 0|H]))
    assert sw == 0x9000 and len(p47) == 65, f"GET_PUBKEY 47'/969'/0' failed: {hex(sw)}"
    results["bip47_pub33"] = p47[:33].hex()
    results["bip47_chain32"] = p47[33:65].hex()
    print(f"[PASS] GET_PUBKEY m/47'/969'/0': pub={results['bip47_pub33'][:18]}...")

    # Also derive m/44'/969'/0'/0/0 pubkey for Schnorr & MuSig tests
    p44_0, sw = send_apdu(0xE0, 0x02, 0x00, 0x00, encode_path([44|H, 969|H, 0|H, 0, 0]))
    assert sw == 0x9000 and len(p44_0) == 33
    results["bip44_0_0_pub33"] = p44_0.hex()

    # 3. INS 0x03: BIP47_SHARED_SECRET (using generator G as test counterparty pub65!)
    G_uncomp = bytes.fromhex(
        "04"
        "79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798"
        "483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8"
    )
    ecdh_req = struct.pack(">II", 0, 0) + G_uncomp
    s_recv, sw = send_apdu(0xE0, 0x03, 0x00, 0x00, ecdh_req)
    assert sw == 0x9000 and len(s_recv) == 32, f"BIP47_SHARED_SECRET failed: {hex(sw)}"
    results["bip47_s_G_idx0"] = s_recv.hex()
    print(f"[PASS] BIP47_SHARED_SECRET(idx=0, G): {results['bip47_s_G_idx0'][:18]}...")

    # 4. INS 0x04: SIGN_SCHNORR (1-input BIP-44 m/44'/969'/0'/0/0)
    tx_hash = hashlib.sha256(b"quai-qi-test-tx-1").digest()
    results["tx_hash"] = tx_hash.hex()
    summary = b"Send Qi"
    schnorr_req = tx_hash + encode_path([44|H, 969|H, 0|H, 0, 0]) + struct.pack(">Q", 1250) + bytes([len(summary)]) + summary
    t = approve_nbgl_review_in_bg()
    sig64, sw = send_apdu(0xE0, 0x04, 0x00, 0x00, schnorr_req)
    t._stop_evt.set()
    t.join(timeout=3)
    assert sw == 0x9000 and len(sig64) == 64, f"SIGN_SCHNORR BIP-44 failed: {hex(sw)}"
    results["schnorr_sig64"] = sig64.hex()
    print(f"[PASS] SIGN_SCHNORR (BIP-44): {results['schnorr_sig64'][:24]}...")

    # 5. INS 0x05 + 0x06 + 0x07: MUSIG2 2-input (input 0 = BIP-44 0/0, input 1 = BIP-47 idx 0 with G)
    musig_hash = hashlib.sha256(b"quai-qi-musig-tx-2").digest()
    results["musig_hash"] = musig_hash.hex()
    ms_summary = b"Qi -> QUAI"
    init_req = musig_hash + struct.pack(">HQ", 2, 5000) + bytes([len(ms_summary)]) + ms_summary
    t2 = approve_nbgl_review_in_bg()
    _, sw = send_apdu(0xE0, 0x05, 0x00, 0x00, init_req)
    t2._stop_evt.set()
    t2.join(timeout=3)
    assert sw == 0x9000, f"MUSIG_INIT failed: {hex(sw)}"

    n0, sw = send_apdu(0xE0, 0x06, 0x00, 0x00, struct.pack(">H", 0))
    assert sw == 0x9000 and len(n0) == 66, f"MUSIG_GEN_NONCE(0) failed: {hex(sw)}"
    n1, sw = send_apdu(0xE0, 0x06, 0x00, 0x00, struct.pack(">H", 1))
    assert sw == 0x9000 and len(n1) == 66, f"MUSIG_GEN_NONCE(1) failed: {hex(sw)}"
    results["musig_nonce0"] = n0.hex()
    results["musig_nonce1"] = n1.hex()
    print("[PASS] MUSIG_GEN_NONCE x2 generated 66B public nonces!")

    # Write intermediate results so Node can verify + compute exact MuSig2 challenge, OR test partialSign with fixed coeffs!
    b_coeff = hashlib.sha256(b"b_coeff").digest()
    e_chal  = hashlib.sha256(b"e_chal").digest()
    a0      = hashlib.sha256(b"a0").digest()
    a1      = hashlib.sha256(b"a1").digest()
    flags   = 0x03 # negR + negQ

    p0_req = struct.pack(">HB", 0, flags) + b_coeff + e_chal + a0 + encode_path([44|H, 969|H, 0|H, 0, 0])
    s0, sw = send_apdu(0xE0, 0x07, 0x00, 0x00, p0_req)
    assert sw == 0x9000 and len(s0) == 32, f"MUSIG_PARTIAL_SIGN(0) failed: {hex(sw)}"

    p1_req = struct.pack(">HB", 1, flags) + b_coeff + e_chal + a1 + struct.pack(">II", 0, 0) + G_uncomp
    s1, sw = send_apdu(0xE0, 0x07, 0x01, 0x00, p1_req)
    assert sw == 0x9000 and len(s1) == 32, f"MUSIG_PARTIAL_SIGN(1) failed: {hex(sw)}"

    # Verify strict one-shot wipe: calling INS 0x07 again MUST FAIL with SW_BAD_STATE (0x6982)!
    _, sw_replay = send_apdu(0xE0, 0x07, 0x00, 0x00, p0_req)
    assert sw_replay == 0x6982, f"Expected replay rejection 0x6982, got {hex(sw_replay)}"
    print("[PASS] MUSIG_PARTIAL_SIGN x2 (BIP-44 + BIP-47) + one-shot replay protection verified!")

    results["musig_b"] = b_coeff.hex()
    results["musig_e"] = e_chal.hex()
    results["musig_a0"] = a0.hex()
    results["musig_a1"] = a1.hex()
    results["musig_flags"] = flags
    results["musig_s0"] = s0.hex()
    results["musig_s1"] = s1.hex()

    # 6. INS 0x08: SIGN_QUAI_PROTO (QUAI -> Qi conversion on m/44'/994'/0'/0/0 to 0x00f7...)
    assert (data[0], data[1], data[2]) == (1, 2, 0), f"Expected Quai Qi v1.2.0, got v{data[0]}.{data[1]}.{data[2]}"
    assert (data[3] & 0x0C) == 0x0C, f"Expected flags bits 0x04|0x08 for INS 0x08 Fee/Slippage UI, got 0x{data[3]:02x}"
    proto_hex = (
        "0800121400f75961936d2aafbbd238891f530147fad2916c"
        "1800220a01b1ae4d6e2ef500000028c0843d320200643a0109420506a86cac104a00"
    )
    quai_path = encode_path([44|H, 994|H, 0|H, 0, 0])
    proto_req = quai_path + bytes.fromhex(proto_hex)
    seen_proto_ui = []
    t3 = approve_nbgl_review_in_bg(seen_proto_ui)
    qsig, sw = send_apdu(0xE0, 0x08, 0x00, 0x00, proto_req)
    t3._stop_evt.set()
    t3.join(timeout=6)
    assert sw == 0x9000 and len(qsig) == 65, f"SIGN_QUAI_PROTO failed: {hex(sw)}"
    ev_all = api_get("/events")
    ui_blob = " ".join([*(seen_proto_ui), *(e.get("text", "") for e in ev_all.get("events", [])[-30:])])
    assert "Max Fee" in ui_blob, f"Expected 'Max Fee' in Speculos UI events, saw: {ui_blob}"
    assert "1.00%" in ui_blob, f"Expected '1.00%' slippage in Speculos UI events, saw: {ui_blob}"
    results["quai_proto_hex"] = proto_hex
    results["quai_proto_sig65"] = qsig.hex()
    print(f"[PASS] SIGN_QUAI_PROTO v1.2.0 (INS 0x08 + Max Fee + 1.00% Slippage UI, v={qsig[0]}): {qsig.hex()[:24]}...")

    with open("/app/ledger-app-qi/dist/speculos-output.json", "w") as f:
        json.dump(results, f, indent=2)
    print("ALL SPECULOS APDU TESTS PASSED!")

if __name__ == "__main__":
    main()
