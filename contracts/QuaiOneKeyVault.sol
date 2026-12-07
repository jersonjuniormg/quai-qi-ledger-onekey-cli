// SPDX-License-Identifier: MIT
pragma solidity 0.8.19;

/**
 * @title QuaiOneKeyVault
 * @notice Minimal, immutable, single-owner native QUAI vault controlled exclusively
 *         by an off-chain hardware wallet (OneKey Classic 1S) via EIP-191 personal_sign
 *         (EthereumSignMessage on standard path m/44'/60'/0'/0/0).
 *
 *         Because the signed payload is human-readable ASCII containing chainId, vault address,
 *         recipient address, amount (in wei), nonce, and expiration timestamp, the user can
 *         verify the exact transfer details directly on the OneKey Classic 1S screen before
 *         approving. Any relayer wallet with a small amount of QUAI for gas can submit the
 *         signed withdrawal on Quai Cyprus-1 without ever having custody of vault funds.
 */
contract QuaiOneKeyVault {
    address public immutable owner;
    uint256 public nonce;

    bytes16 private constant HEX_DIGITS = "0123456789abcdef";
    // secp256k1n / 2 (EIP-2 malleability protection)
    uint256 private constant SECP256K1_HALF_N =
        0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;

    event Deposited(address indexed sender, uint256 amount);
    event TransferExecuted(
        address indexed to,
        uint256 amount,
        uint256 indexed usedNonce,
        address indexed relayer
    );

    constructor(address _owner) {
        require(_owner != address(0), "ZERO_OWNER");
        owner = _owner;
    }

    receive() external payable {
        if (msg.value > 0) {
            emit Deposited(msg.sender, msg.value);
        }
    }

    /**
     * @notice Builds the exact human-readable ASCII authorization text shown on the OneKey screen.
     */
    function buildTransferMessage(
        address to,
        uint256 amount,
        uint256 txNonce,
        uint256 deadline
    ) public view returns (string memory) {
        return string(
            abi.encodePacked(
                "QuaiVault\nChain: ",
                _uintToString(block.chainid),
                "\nVault: ",
                _addressToHexLower(address(this)),
                "\nTo: ",
                _addressToHexLower(to),
                "\nWei: ",
                _uintToString(amount),
                "\nNonce: ",
                _uintToString(txNonce),
                "\nExp: ",
                _uintToString(deadline)
            )
        );
    }

    /**
     * @notice Computes the EIP-191 Ethereum Signed Message hash for the transfer authorization.
     */
    function getTransferHash(
        address to,
        uint256 amount,
        uint256 txNonce,
        uint256 deadline
    ) public view returns (bytes32) {
        bytes memory message = bytes(buildTransferMessage(to, amount, txNonce, deadline));
        return keccak256(
            abi.encodePacked(
                "\x19Ethereum Signed Message:\n",
                _uintToString(message.length),
                message
            )
        );
    }

    /**
     * @notice Executes a native QUAI transfer authorized by the OneKey hardware owner.
     *         Can be submitted by any gas relayer; only a valid owner signature can move funds.
     */
    function executeTransfer(
        address payable to,
        uint256 amount,
        uint256 deadline,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external {
        require(to != address(0), "ZERO_TO");
        require(amount > 0, "ZERO_AMOUNT");
        require(amount <= address(this).balance, "INSUFFICIENT_VAULT_BALANCE");
        require(block.timestamp <= deadline, "SIGNATURE_EXPIRED");

        uint256 currentNonce = nonce;
        bytes32 ethSignedHash = getTransferHash(to, amount, currentNonce, deadline);

        uint8 normalizedV = v < 27 ? v + 27 : v;
        require(normalizedV == 27 || normalizedV == 28, "INVALID_V");
        require(uint256(s) <= SECP256K1_HALF_N, "MALLEABLE_S");

        address recovered = ecrecover(ethSignedHash, normalizedV, r, s);
        require(recovered != address(0) && recovered == owner, "INVALID_OWNER_SIGNATURE");

        // Checks-Effects-Interactions: advance nonce before external call
        nonce = currentNonce + 1;

        (bool sent, ) = to.call{value: amount}("");
        require(sent, "QUAI_TRANSFER_FAILED");

        emit TransferExecuted(to, amount, currentNonce, msg.sender);
    }

    function _uintToString(uint256 value) internal pure returns (string memory) {
        if (value == 0) {
            return "0";
        }
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) {
            digits++;
            temp /= 10;
        }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + uint256(value % 10)));
            value /= 10;
        }
        return string(buffer);
    }

    function _addressToHexLower(address addr) internal pure returns (string memory) {
        bytes20 data = bytes20(addr);
        bytes memory str = new bytes(42);
        str[0] = "0";
        str[1] = "x";
        for (uint256 i = 0; i < 20; i++) {
            str[2 + i * 2] = HEX_DIGITS[uint8(data[i] >> 4)];
            str[3 + i * 2] = HEX_DIGITS[uint8(data[i] & 0x0f)];
        }
        return string(str);
    }
}
