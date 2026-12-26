import { ethers } from "ethers";

// =====================================================================
// CONTRACT & NETWORK CONFIGURATION
// =====================================================================
// Step 36: Replace SEPOLIA_CONTRACT_ADDRESS with your deployed Sepolia
// CampusRewardToken address before testing on Sepolia or deploying to Vercel.
const SEPOLIA_CHAIN_ID = 11155111;
const SEPOLIA_CONTRACT_ADDRESS = "0xF58DDe1556324c8cfe47dDc18499D378b80A2f37";

// Optional local testing switch (Steps 11 & 20):
// Set ALLOW_LOCAL_HARDHAT = true and paste your localhost deployment address
// only while testing on Hardhat local node (chainId 31337).
// Keep ALLOW_LOCAL_HARDHAT = false for public Sepolia/Vercel deployment (Step 44).
const ALLOW_LOCAL_HARDHAT = false;
const LOCAL_CHAIN_ID = 31337;
const LOCAL_CONTRACT_ADDRESS = "0x0000000000000000000000000000000000000000";

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const HISTORY_STORAGE_KEY = "crs_transaction_history_v1";

// Standard OpenZeppelin v5 ERC-20 ABI matching CampusRewardToken.sol
const CONTRACT_ABI = [
    "function name() view returns (string)",
    "function symbol() view returns (string)",
    "function decimals() view returns (uint8)",
    "function totalSupply() view returns (uint256)",
    "function balanceOf(address account) view returns (uint256)",
    "function transfer(address to, uint256 value) returns (bool)",
    "function allowance(address owner, address spender) view returns (uint256)",
    "function approve(address spender, uint256 value) returns (bool)",
    "function transferFrom(address from, address to, uint256 value) returns (bool)",
    "event Transfer(address indexed from, address indexed to, uint256 value)",
    "event Approval(address indexed owner, address indexed spender, uint256 value)",
    "error ERC20InsufficientBalance(address sender, uint256 balance, uint256 needed)",
    "error ERC20InsufficientAllowance(address spender, uint256 allowance, uint256 needed)",
    "error ERC20InvalidSender(address sender)",
    "error ERC20InvalidReceiver(address receiver)",
    "error ERC20InvalidApprover(address approver)",
    "error ERC20InvalidSpender(address spender)"
];

// =====================================================================
// APPLICATION STATE
// =====================================================================
let provider = null;
let signer = null;
let contract = null;
let currentAccount = null;
let currentChainId = null;
let tokenDecimals = 18;
let tokenSymbol = "CRS";
let contractAddress = SEPOLIA_CONTRACT_ADDRESS;
let pendingReward = null;
let listenersAttached = false;

// =====================================================================
// DOM ELEMENTS
// =====================================================================
const el = {
    connectBtn: document.getElementById("connectBtn"),
    disconnectBtn: document.getElementById("disconnectBtn"),
    switchNetworkBtn: document.getElementById("switchNetworkBtn"),
    networkBadge: document.getElementById("networkBadge"),
    walletBadge: document.getElementById("walletBadge"),

    statusBanner: document.getElementById("statusBanner"),
    statusTitle: document.getElementById("statusTitle"),
    statusMessage: document.getElementById("statusMessage"),
    dismissBannerBtn: document.getElementById("dismissBannerBtn"),
    configBanner: document.getElementById("configBanner"),

    walletAddress: document.getElementById("walletAddress"),
    copyAddressBtn: document.getElementById("copyAddressBtn"),
    networkName: document.getElementById("networkName"),
    contractAddressDisplay: document.getElementById("contractAddressDisplay"),
    contractEtherscanLink: document.getElementById("contractEtherscanLink"),

    tokenName: document.getElementById("tokenName"),
    tokenSymbol: document.getElementById("tokenSymbol"),
    tokenTotalSupply: document.getElementById("tokenTotalSupply"),
    walletBalance: document.getElementById("walletBalance"),
    refreshBalanceBtn: document.getElementById("refreshBalanceBtn"),

    rewardForm: document.getElementById("rewardForm"),
    rewardStudentAddress: document.getElementById("rewardStudentAddress"),
    rewardCategory: document.getElementById("rewardCategory"),
    rewardAmount: document.getElementById("rewardAmount"),
    rewardPreviewBox: document.getElementById("rewardPreviewBox"),
    previewStudent: document.getElementById("previewStudent"),
    previewCategory: document.getElementById("previewCategory"),
    previewAmount: document.getElementById("previewAmount"),
    confirmRewardBtn: document.getElementById("confirmRewardBtn"),
    cancelRewardBtn: document.getElementById("cancelRewardBtn"),

    transferForm: document.getElementById("transferForm"),
    transferTo: document.getElementById("transferTo"),
    transferAmount: document.getElementById("transferAmount"),
    transferBtn: document.getElementById("transferBtn"),
    transferResult: document.getElementById("transferResult"),

    balanceLookupForm: document.getElementById("balanceLookupForm"),
    lookupAddress: document.getElementById("lookupAddress"),
    lookupBalanceBtn: document.getElementById("lookupBalanceBtn"),
    balanceLookupResult: document.getElementById("balanceLookupResult"),

    approveForm: document.getElementById("approveForm"),
    approveSpender: document.getElementById("approveSpender"),
    approveAmount: document.getElementById("approveAmount"),
    approveBtn: document.getElementById("approveBtn"),
    approveResult: document.getElementById("approveResult"),

    allowanceLookupForm: document.getElementById("allowanceLookupForm"),
    allowanceOwner: document.getElementById("allowanceOwner"),
    allowanceSpender: document.getElementById("allowanceSpender"),
    allowanceLookupBtn: document.getElementById("allowanceLookupBtn"),
    allowanceLookupResult: document.getElementById("allowanceLookupResult"),

    transferFromForm: document.getElementById("transferFromForm"),
    tfOwner: document.getElementById("tfOwner"),
    tfRecipient: document.getElementById("tfRecipient"),
    tfAmount: document.getElementById("tfAmount"),
    transferFromBtn: document.getElementById("transferFromBtn"),
    transferFromResult: document.getElementById("transferFromResult"),

    revokeForm: document.getElementById("revokeForm"),
    revokeSpender: document.getElementById("revokeSpender"),
    revokeBtn: document.getElementById("revokeBtn"),
    revokeResult: document.getElementById("revokeResult"),

    historyBody: document.getElementById("historyBody"),
    clearHistoryBtn: document.getElementById("clearHistoryBtn")
};

// =====================================================================
// UI & FORMATTING HELPERS
// =====================================================================
function shortenAddress(address) {
    if (!address || address.length < 10) return address || "—";
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function shortenHash(hash) {
    if (!hash || hash.length < 14) return hash || "—";
    return `${hash.slice(0, 10)}...${hash.slice(-6)}`;
}

function formatCRS(value) {
    const formatted = ethers.formatUnits(value, tokenDecimals);
    const [whole, fraction] = formatted.split(".");
    const groupedWhole = Number(whole).toLocaleString("en-US");
    if (!fraction || /^0+$/.test(fraction)) {
        return `${groupedWhole} ${tokenSymbol}`;
    }
    const trimmed = fraction.replace(/0+$/, "").slice(0, 6);
    return `${groupedWhole}.${trimmed} ${tokenSymbol}`;
}

function getExplorerBase(chainId) {
    if (Number(chainId) === SEPOLIA_CHAIN_ID) {
        return "https://sepolia.etherscan.io";
    }
    return null;
}

function getNetworkLabel(chainId) {
    const id = Number(chainId);
    if (id === SEPOLIA_CHAIN_ID) return "Sepolia Testnet (11155111)";
    if (id === LOCAL_CHAIN_ID) return "Hardhat Localhost (31337)";
    return `Unsupported Network (${id})`;
}

function isSupportedChain(chainId) {
    const id = Number(chainId);
    if (id === SEPOLIA_CHAIN_ID) return true;
    if (ALLOW_LOCAL_HARDHAT && id === LOCAL_CHAIN_ID) return true;
    return false;
}

function getConfiguredAddressForChain(chainId) {
    const id = Number(chainId);
    if (id === SEPOLIA_CHAIN_ID) return SEPOLIA_CONTRACT_ADDRESS;
    if (ALLOW_LOCAL_HARDHAT && id === LOCAL_CHAIN_ID) return LOCAL_CONTRACT_ADDRESS;
    return SEPOLIA_CONTRACT_ADDRESS;
}

function isAddressConfigured(address) {
    return Boolean(address) && ethers.isAddress(address) && address !== ZERO_ADDRESS;
}

function showBanner(type, title, message) {
    el.statusBanner.className = `alert alert-${type}`;
    el.statusTitle.textContent = title;
    el.statusMessage.textContent = message;
    el.statusBanner.classList.remove("hidden");
}

function hideBanner() {
    el.statusBanner.classList.add("hidden");
}

function showOpResult(targetEl, type, htmlContent) {
    targetEl.className = `op-result ${type}`;
    targetEl.innerHTML = htmlContent;
    targetEl.classList.remove("hidden");
}

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = String(text ?? "");
    return div.innerHTML;
}

function renderContractDisplay(addr, chainId) {
    if (!isAddressConfigured(addr)) {
        el.contractAddressDisplay.textContent = "Not configured";
        el.contractEtherscanLink.classList.add("hidden");
        el.configBanner.classList.remove("hidden");
        return;
    }

    el.configBanner.classList.add("hidden");
    el.contractAddressDisplay.textContent = addr;

    const explorer = getExplorerBase(chainId ?? SEPOLIA_CHAIN_ID);
    if (explorer) {
        el.contractEtherscanLink.href = `${explorer}/address/${addr}`;
        el.contractEtherscanLink.classList.remove("hidden");
    } else {
        el.contractEtherscanLink.classList.add("hidden");
    }
}

function setButtonBusy(button, isBusy, busyText, idleText) {
    if (!button) return;
    button.disabled = isBusy;
    button.textContent = isBusy ? busyText : idleText;
}

// =====================================================================
// VALIDATION & ERROR HANDLING (Step 30)
// =====================================================================
function requireConnectedContract() {
    if (!window.ethereum) {
        throw new Error("MetaMask is not installed. Please install the MetaMask extension first.");
    }
    if (!currentAccount || !provider || !signer) {
        throw new Error("Wallet is disconnected. Please click 'Connect Wallet' first.");
    }
    if (!isSupportedChain(currentChainId)) {
        throw new Error(
            `Wrong network detected (Chain ID: ${currentChainId}). Please switch MetaMask to Ethereum Sepolia (Chain ID: ${SEPOLIA_CHAIN_ID}).`
        );
    }
    if (!isAddressConfigured(contractAddress)) {
        throw new Error(
            "Contract address is not configured. Deploy CampusRewardToken and update SEPOLIA_CONTRACT_ADDRESS in frontend/app.js."
        );
    }
    if (!contract) {
        throw new Error("Smart contract instance is not initialized. Reconnect your wallet.");
    }
}

function validateAddress(address, label) {
    const cleaned = (address || "").trim();
    if (!cleaned || !ethers.isAddress(cleaned)) {
        throw new Error(`Invalid ${label} address. Please enter a valid 0x Ethereum address.`);
    }
    return ethers.getAddress(cleaned);
}

function parsePositiveAmount(rawAmount) {
    const cleaned = String(rawAmount ?? "").trim();
    if (!cleaned || Number.isNaN(Number(cleaned))) {
        throw new Error("Please enter a valid numeric CRS amount.");
    }
    if (Number(cleaned) <= 0) {
        throw new Error("Token amount must be greater than zero.");
    }
    let parsed;
    try {
        parsed = ethers.parseUnits(cleaned, tokenDecimals);
    } catch {
        throw new Error(`Amount has invalid formatting or exceeds ${tokenDecimals} decimal places.`);
    }
    if (parsed <= 0n) {
        throw new Error("Token amount must be greater than zero.");
    }
    return parsed;
}

function parseBlockchainError(error) {
    if (!error) return "An unknown error occurred.";

    // User rejected MetaMask prompt
    if (
        error.code === 4001 ||
        error.code === "ACTION_REJECTED" ||
        error?.info?.error?.code === 4001
    ) {
        return "Transaction rejected in MetaMask.";
    }

    // OpenZeppelin v5 custom error decoding
    const errorName = error?.revert?.name || error?.data?.errorName;
    if (errorName === "ERC20InsufficientBalance") {
        return "Insufficient CRS token balance for this transaction.";
    }
    if (errorName === "ERC20InsufficientAllowance") {
        return "Insufficient approved allowance for this delegated transfer.";
    }
    if (errorName === "ERC20InvalidReceiver") {
        return "Invalid receiver address.";
    }
    if (errorName === "ERC20InvalidSpender") {
        return "Invalid spender address.";
    }

    const msg = error.shortMessage || error.reason || error.message || "";
    if (/insufficient balance|ERC20InsufficientBalance/i.test(msg)) {
        return "Insufficient CRS token balance for this transaction.";
    }
    if (/insufficient allowance|ERC20InsufficientAllowance/i.test(msg)) {
        return "Insufficient approved allowance for this delegated transfer.";
    }
    if (/insufficient funds for gas/i.test(msg)) {
        return "Insufficient Sepolia ETH in your wallet to pay for gas fees.";
    }
    if (/user rejected|user denied/i.test(msg)) {
        return "Transaction rejected in MetaMask.";
    }
    if (msg) {
        return msg.length > 220 ? `${msg.slice(0, 220)}...` : msg;
    }
    return "Blockchain transaction failed. Please check the console for details.";
}

// =====================================================================
// TRANSACTION HISTORY (Session Storage - Step 29)
// =====================================================================
function loadHistory() {
    try {
        const raw = sessionStorage.getItem(HISTORY_STORAGE_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

function saveHistory(items) {
    try {
        sessionStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(items));
    } catch {
        // Ignore storage quota issues
    }
}

function addHistoryEntry(entry) {
    const items = loadHistory();
    items.unshift({
        ...entry,
        timestamp: new Date().toISOString()
    });
    saveHistory(items.slice(0, 50));
    renderHistory();
}

function renderHistory() {
    const items = loadHistory();
    if (!items.length) {
        el.historyBody.innerHTML = `
            <tr>
                <td colspan="7" class="empty-state">
                    No transactions recorded in this session yet.
                </td>
            </tr>
        `;
        return;
    }

    el.historyBody.innerHTML = items
        .map((item) => {
            const explorer = getExplorerBase(item.chainId);
            const hashCell = item.hash
                ? explorer
                    ? `<a class="tx-link" href="${explorer}/tx/${encodeURIComponent(item.hash)}" target="_blank" rel="noopener noreferrer">${escapeHtml(shortenHash(item.hash))} &#8599;</a>`
                    : `<span class="mono">${escapeHtml(shortenHash(item.hash))} (Local)</span>`
                : "—";

            const statusClass =
                item.status === "Confirmed" ? "tx-status-confirmed" : "tx-status-failed";

            return `
                <tr>
                    <td><span class="tx-type">${escapeHtml(item.type)}</span></td>
                    <td class="mono" title="${escapeHtml(item.from)}">${escapeHtml(shortenAddress(item.from))}</td>
                    <td class="mono" title="${escapeHtml(item.to)}">${escapeHtml(shortenAddress(item.to))}</td>
                    <td><strong>${escapeHtml(item.amount)}</strong></td>
                    <td>${escapeHtml(item.category || "—")}</td>
                    <td>${hashCell}</td>
                    <td class="${statusClass}">${escapeHtml(item.status)}</td>
                </tr>
            `;
        })
        .join("");
}

function txHashHtml(hash) {
    if (!hash) return "";
    const explorer = getExplorerBase(currentChainId);
    if (explorer) {
        return `Tx: <a href="${explorer}/tx/${encodeURIComponent(hash)}" target="_blank" rel="noopener noreferrer">${escapeHtml(shortenHash(hash))} &#8599;</a>`;
    }
    return `Tx: <span class="mono">${escapeHtml(shortenHash(hash))}</span>`;
}

// =====================================================================
// WALLET CONNECTION & TOKEN INFO (Steps 16 - 19)
// =====================================================================
function attachMetaMaskListeners() {
    if (!window.ethereum || listenersAttached) return;
    listenersAttached = true;

    window.ethereum.on("accountsChanged", async (accounts) => {
        if (!currentAccount) return; // App session is disconnected
        if (!accounts || accounts.length === 0) {
            disconnectWallet("MetaMask disconnected your wallet.");
            return;
        }
        try {
            currentAccount = ethers.getAddress(accounts[0]);
            signer = await provider.getSigner();
            contract = isAddressConfigured(contractAddress)
                ? new ethers.Contract(contractAddress, CONTRACT_ABI, signer)
                : null;
            updateWalletUI();
            await loadTokenInfo();
            showBanner("info", "Account Switched", `Now connected to ${shortenAddress(currentAccount)}.`);
        } catch (error) {
            showBanner("error", "Account Switch Error", parseBlockchainError(error));
        }
    });

    window.ethereum.on("chainChanged", async () => {
        if (!currentAccount) return;
        await initializeSessionFromProvider();
    });
}

function updateWalletUI() {
    if (!currentAccount) {
        el.connectBtn.classList.remove("hidden");
        el.disconnectBtn.classList.add("hidden");
        el.walletBadge.classList.add("hidden");
        el.copyAddressBtn.classList.add("hidden");
        el.switchNetworkBtn.classList.add("hidden");

        el.networkBadge.className = "status-pill status-neutral";
        el.networkBadge.textContent = "Not Connected";
        el.walletAddress.textContent = "Not connected";
        el.networkName.textContent = "Disconnected";
        el.walletBalance.textContent = `0 ${tokenSymbol}`;
        return;
    }

    el.connectBtn.classList.add("hidden");
    el.disconnectBtn.classList.remove("hidden");
    el.walletBadge.textContent = shortenAddress(currentAccount);
    el.walletBadge.classList.remove("hidden");
    el.walletAddress.textContent = currentAccount;
    el.copyAddressBtn.classList.remove("hidden");

    const supported = isSupportedChain(currentChainId);
    el.networkName.textContent = getNetworkLabel(currentChainId);
    if (supported) {
        el.networkBadge.className = "status-pill status-ok";
        el.networkBadge.textContent =
            Number(currentChainId) === SEPOLIA_CHAIN_ID ? "Sepolia" : "Hardhat Local";
        el.switchNetworkBtn.classList.add("hidden");
    } else {
        el.networkBadge.className = "status-pill status-bad";
        el.networkBadge.textContent = "Wrong Network";
        el.switchNetworkBtn.classList.remove("hidden");
    }
}

async function initializeSessionFromProvider() {
    provider = new ethers.BrowserProvider(window.ethereum);
    const network = await provider.getNetwork();
    currentChainId = Number(network.chainId);
    signer = await provider.getSigner();
    currentAccount = ethers.getAddress(await signer.getAddress());

    contractAddress = getConfiguredAddressForChain(currentChainId);
    renderContractDisplay(contractAddress, currentChainId);
    updateWalletUI();

    if (!isSupportedChain(currentChainId)) {
        contract = null;
        el.walletBalance.textContent = "—";
        el.tokenTotalSupply.textContent = "—";
        showBanner(
            "error",
            "Unsupported Network",
            `Connected to Chain ID ${currentChainId}. Please switch MetaMask to Ethereum Sepolia (Chain ID ${SEPOLIA_CHAIN_ID}).`
        );
        return;
    }

    if (!isAddressConfigured(contractAddress)) {
        contract = null;
        el.walletBalance.textContent = "—";
        el.tokenTotalSupply.textContent = "—";
        showBanner(
            "warning",
            "Contract Not Configured",
            "Wallet connected, but SEPOLIA_CONTRACT_ADDRESS is not set yet in frontend/app.js."
        );
        return;
    }

    contract = new ethers.Contract(contractAddress, CONTRACT_ABI, signer);
    await loadTokenInfo();
    showBanner("success", "Wallet Connected", `Connected to ${shortenAddress(currentAccount)} on ${getNetworkLabel(currentChainId)}.`);
}

async function connectWallet() {
    if (!window.ethereum) {
        showBanner(
            "error",
            "MetaMask Required",
            "MetaMask was not detected in your browser. Please install the MetaMask extension and refresh."
        );
        return;
    }

    setButtonBusy(el.connectBtn, true, "Connecting...", "Connect Wallet");
    try {
        await window.ethereum.request({ method: "eth_requestAccounts" });
        attachMetaMaskListeners();
        await initializeSessionFromProvider();
    } catch (error) {
        showBanner("error", "Connection Failed", parseBlockchainError(error));
    } finally {
        setButtonBusy(el.connectBtn, false, "Connecting...", "Connect Wallet");
    }
}

function disconnectWallet(customMessage) {
    provider = null;
    signer = null;
    contract = null;
    currentAccount = null;
    currentChainId = null;
    pendingReward = null;

    el.rewardPreviewBox.classList.add("hidden");
    el.tokenTotalSupply.textContent = "—";
    updateWalletUI();
    showBanner(
        "info",
        "Wallet Disconnected",
        customMessage || "Application session cleared. (You may also revoke site permissions in MetaMask if desired.)"
    );
}

async function switchToSepolia() {
    if (!window.ethereum) return;
    try {
        await window.ethereum.request({
            method: "wallet_switchEthereumChain",
            params: [{ chainId: "0xaa36a7" }] // 11155111 in hex
        });
    } catch (error) {
        showBanner("error", "Network Switch Failed", parseBlockchainError(error));
    }
}

async function loadTokenInfo() {
    if (!contract || !currentAccount) return;
    try {
        const [name, symbol, decimals, supply, balance] = await Promise.all([
            contract.name(),
            contract.symbol(),
            contract.decimals(),
            contract.totalSupply(),
            contract.balanceOf(currentAccount)
        ]);

        tokenDecimals = Number(decimals);
        tokenSymbol = symbol;

        el.tokenName.textContent = name;
        el.tokenSymbol.textContent = symbol;
        el.tokenTotalSupply.textContent = formatCRS(supply);
        el.walletBalance.textContent = formatCRS(balance);
    } catch (error) {
        showBanner(
            "error",
            "Unable to Read Contract",
            `Failed to load CRS token details. Confirm the contract address matches the selected network. (${parseBlockchainError(error)})`
        );
    }
}

async function refreshBalance() {
    try {
        requireConnectedContract();
        const balance = await contract.balanceOf(currentAccount);
        el.walletBalance.textContent = formatCRS(balance);
        showBanner("info", "Balance Refreshed", `Current balance: ${formatCRS(balance)}.`);
    } catch (error) {
        showBanner("error", "Refresh Failed", parseBlockchainError(error));
    }
}

// =====================================================================
// TOKEN OPERATIONS (Steps 21 - 28)
// =====================================================================
async function handleTransfer(event) {
    event.preventDefault();
    let txHash = null;
    let toAddr = "";
    let amountLabel = "";

    setButtonBusy(el.transferBtn, true, "Transferring...", "Transfer CRS");
    try {
        requireConnectedContract();
        toAddr = validateAddress(el.transferTo.value, "receiver");
        const amountWei = parsePositiveAmount(el.transferAmount.value);
        amountLabel = formatCRS(amountWei);

        const senderBalance = await contract.balanceOf(currentAccount);
        if (senderBalance < amountWei) {
            throw new Error(
                `Insufficient balance. You have ${formatCRS(senderBalance)} but tried to transfer ${amountLabel}.`
            );
        }

        showOpResult(el.transferResult, "info", "Waiting for MetaMask confirmation...");
        const tx = await contract.transfer(toAddr, amountWei);
        txHash = tx.hash;
        showOpResult(el.transferResult, "info", `Transaction submitted. Waiting for confirmation... ${txHashHtml(txHash)}`);

        const receipt = await tx.wait();
        const status = receipt && receipt.status === 1 ? "Confirmed" : "Failed";
        if (status !== "Confirmed") {
            throw new Error("Transaction reverted on-chain.");
        }

        const updatedSenderBal = await contract.balanceOf(currentAccount);
        const updatedReceiverBal = await contract.balanceOf(toAddr);
        el.walletBalance.textContent = formatCRS(updatedSenderBal);

        addHistoryEntry({
            type: "Transfer",
            from: currentAccount,
            to: toAddr,
            amount: amountLabel,
            category: "—",
            hash: txHash,
            status: "Confirmed",
            chainId: currentChainId
        });

        showOpResult(
            el.transferResult,
            "success",
            `Transferred <strong>${escapeHtml(amountLabel)}</strong> to <span class="mono">${escapeHtml(shortenAddress(toAddr))}</span>.<br/>` +
                `Your balance: <strong>${escapeHtml(formatCRS(updatedSenderBal))}</strong> &middot; ` +
                `Receiver balance: <strong>${escapeHtml(formatCRS(updatedReceiverBal))}</strong><br/>${txHashHtml(txHash)}`
        );
        showBanner("success", "Transfer Confirmed", `Sent ${amountLabel} to ${shortenAddress(toAddr)}.`);
        el.transferForm.reset();
    } catch (error) {
        const message = parseBlockchainError(error);
        if (txHash) {
            addHistoryEntry({
                type: "Transfer",
                from: currentAccount || "—",
                to: toAddr || "—",
                amount: amountLabel || "—",
                category: "—",
                hash: txHash,
                status: "Failed",
                chainId: currentChainId
            });
        }
        showOpResult(el.transferResult, "error", escapeHtml(message));
        showBanner("error", "Transfer Failed", message);
    } finally {
        setButtonBusy(el.transferBtn, false, "Transferring...", "Transfer CRS");
    }
}

async function handleBalanceLookup(event) {
    event.preventDefault();
    setButtonBusy(el.lookupBalanceBtn, true, "Checking...", "Check Balance");
    try {
        requireConnectedContract();
        const targetAddr = validateAddress(el.lookupAddress.value, "wallet");
        const balance = await contract.balanceOf(targetAddr);
        showOpResult(
            el.balanceLookupResult,
            "success",
            `Balance of <span class="mono">${escapeHtml(shortenAddress(targetAddr))}</span>:<br/>` +
                `<strong>${escapeHtml(formatCRS(balance))}</strong>`
        );
    } catch (error) {
        showOpResult(el.balanceLookupResult, "error", escapeHtml(parseBlockchainError(error)));
    } finally {
        setButtonBusy(el.lookupBalanceBtn, false, "Checking...", "Check Balance");
    }
}

async function handleApprove(event) {
    event.preventDefault();
    let txHash = null;
    let spenderAddr = "";
    let amountLabel = "";

    setButtonBusy(el.approveBtn, true, "Approving...", "Approve Spender");
    try {
        requireConnectedContract();
        spenderAddr = validateAddress(el.approveSpender.value, "spender");
        const amountWei = parsePositiveAmount(el.approveAmount.value);
        amountLabel = formatCRS(amountWei);

        showOpResult(el.approveResult, "info", "Waiting for MetaMask confirmation...");
        const tx = await contract.approve(spenderAddr, amountWei);
        txHash = tx.hash;
        showOpResult(el.approveResult, "info", `Approval submitted. Waiting for confirmation... ${txHashHtml(txHash)}`);

        const receipt = await tx.wait();
        if (!receipt || receipt.status !== 1) {
            throw new Error("Approval transaction reverted on-chain.");
        }

        const updatedAllowance = await contract.allowance(currentAccount, spenderAddr);
        addHistoryEntry({
            type: "Approve",
            from: currentAccount,
            to: spenderAddr,
            amount: amountLabel,
            category: "—",
            hash: txHash,
            status: "Confirmed",
            chainId: currentChainId
        });

        showOpResult(
            el.approveResult,
            "success",
            `Approved <span class="mono">${escapeHtml(shortenAddress(spenderAddr))}</span> to spend ` +
                `<strong>${escapeHtml(formatCRS(updatedAllowance))}</strong>.<br/>${txHashHtml(txHash)}`
        );
        showBanner("success", "Approval Confirmed", `Spender ${shortenAddress(spenderAddr)} approved for ${amountLabel}.`);
        el.approveForm.reset();
    } catch (error) {
        const message = parseBlockchainError(error);
        if (txHash) {
            addHistoryEntry({
                type: "Approve",
                from: currentAccount || "—",
                to: spenderAddr || "—",
                amount: amountLabel || "—",
                category: "—",
                hash: txHash,
                status: "Failed",
                chainId: currentChainId
            });
        }
        showOpResult(el.approveResult, "error", escapeHtml(message));
        showBanner("error", "Approval Failed", message);
    } finally {
        setButtonBusy(el.approveBtn, false, "Approving...", "Approve Spender");
    }
}

async function handleAllowanceLookup(event) {
    event.preventDefault();
    setButtonBusy(el.allowanceLookupBtn, true, "Checking...", "Check Allowance");
    try {
        requireConnectedContract();
        const ownerAddr = validateAddress(el.allowanceOwner.value, "owner");
        const spenderAddr = validateAddress(el.allowanceSpender.value, "spender");
        const allowance = await contract.allowance(ownerAddr, spenderAddr);
        showOpResult(
            el.allowanceLookupResult,
            "success",
            `Remaining allowance for <span class="mono">${escapeHtml(shortenAddress(spenderAddr))}</span> ` +
                `from <span class="mono">${escapeHtml(shortenAddress(ownerAddr))}</span>:<br/>` +
                `<strong>${escapeHtml(formatCRS(allowance))}</strong>`
        );
    } catch (error) {
        showOpResult(el.allowanceLookupResult, "error", escapeHtml(parseBlockchainError(error)));
    } finally {
        setButtonBusy(el.allowanceLookupBtn, false, "Checking...", "Check Allowance");
    }
}

async function handleTransferFrom(event) {
    event.preventDefault();
    let txHash = null;
    let ownerAddr = "";
    let recipientAddr = "";
    let amountLabel = "";

    setButtonBusy(el.transferFromBtn, true, "Executing...", "Execute Transfer From");
    try {
        requireConnectedContract();
        ownerAddr = validateAddress(el.tfOwner.value, "owner");
        recipientAddr = validateAddress(el.tfRecipient.value, "recipient");
        const amountWei = parsePositiveAmount(el.tfAmount.value);
        amountLabel = formatCRS(amountWei);

        const [currentAllowance, ownerBalance] = await Promise.all([
            contract.allowance(ownerAddr, currentAccount),
            contract.balanceOf(ownerAddr)
        ]);

        if (currentAllowance < amountWei) {
            throw new Error(
                `Insufficient allowance. Remaining allowance from owner is ${formatCRS(currentAllowance)}, attempted ${amountLabel}.`
            );
        }
        if (ownerBalance < amountWei) {
            throw new Error(
                `Owner has insufficient CRS balance (${formatCRS(ownerBalance)}).`
            );
        }

        showOpResult(el.transferFromResult, "info", "Waiting for MetaMask confirmation...");
        const tx = await contract.transferFrom(ownerAddr, recipientAddr, amountWei);
        txHash = tx.hash;
        showOpResult(el.transferFromResult, "info", `Delegated transfer submitted. Waiting for confirmation... ${txHashHtml(txHash)}`);

        const receipt = await tx.wait();
        if (!receipt || receipt.status !== 1) {
            throw new Error("Delegated transfer reverted on-chain.");
        }

        const [remainingAllowance, myBal] = await Promise.all([
            contract.allowance(ownerAddr, currentAccount),
            contract.balanceOf(currentAccount)
        ]);
        el.walletBalance.textContent = formatCRS(myBal);

        addHistoryEntry({
            type: "Transfer From",
            from: ownerAddr,
            to: recipientAddr,
            amount: amountLabel,
            category: "—",
            hash: txHash,
            status: "Confirmed",
            chainId: currentChainId
        });

        showOpResult(
            el.transferFromResult,
            "success",
            `Transferred <strong>${escapeHtml(amountLabel)}</strong> from ` +
                `<span class="mono">${escapeHtml(shortenAddress(ownerAddr))}</span> to ` +
                `<span class="mono">${escapeHtml(shortenAddress(recipientAddr))}</span>.<br/>` +
                `Remaining allowance: <strong>${escapeHtml(formatCRS(remainingAllowance))}</strong><br/>${txHashHtml(txHash)}`
        );
        showBanner("success", "Delegated Transfer Confirmed", `Transferred ${amountLabel} via transferFrom.`);
        el.transferFromForm.reset();
    } catch (error) {
        const message = parseBlockchainError(error);
        if (txHash) {
            addHistoryEntry({
                type: "Transfer From",
                from: ownerAddr || "—",
                to: recipientAddr || "—",
                amount: amountLabel || "—",
                category: "—",
                hash: txHash,
                status: "Failed",
                chainId: currentChainId
            });
        }
        showOpResult(el.transferFromResult, "error", escapeHtml(message));
        showBanner("error", "Delegated Transfer Failed", message);
    } finally {
        setButtonBusy(el.transferFromBtn, false, "Executing...", "Execute Transfer From");
    }
}

async function handleRevokeAllowance(event) {
    event.preventDefault();
    let txHash = null;
    let spenderAddr = "";

    setButtonBusy(el.revokeBtn, true, "Revoking...", "Revoke Allowance");
    try {
        requireConnectedContract();
        spenderAddr = validateAddress(el.revokeSpender.value, "spender");

        showOpResult(el.revokeResult, "info", "Waiting for MetaMask confirmation...");
        const tx = await contract.approve(spenderAddr, 0n);
        txHash = tx.hash;
        showOpResult(el.revokeResult, "info", `Revocation submitted. Waiting for confirmation... ${txHashHtml(txHash)}`);

        const receipt = await tx.wait();
        if (!receipt || receipt.status !== 1) {
            throw new Error("Revocation transaction reverted on-chain.");
        }

        const remaining = await contract.allowance(currentAccount, spenderAddr);
        addHistoryEntry({
            type: "Revoke",
            from: currentAccount,
            to: spenderAddr,
            amount: `0 ${tokenSymbol}`,
            category: "—",
            hash: txHash,
            status: "Confirmed",
            chainId: currentChainId
        });

        showOpResult(
            el.revokeResult,
            "success",
            `Allowance revoked for <span class="mono">${escapeHtml(shortenAddress(spenderAddr))}</span>. ` +
                `Remaining allowance: <strong>${escapeHtml(formatCRS(remaining))}</strong>.<br/>${txHashHtml(txHash)}`
        );
        showBanner("success", "Allowance Revoked", `Spender ${shortenAddress(spenderAddr)} allowance is now 0 ${tokenSymbol}.`);
        el.revokeForm.reset();
    } catch (error) {
        const message = parseBlockchainError(error);
        if (txHash) {
            addHistoryEntry({
                type: "Revoke",
                from: currentAccount || "—",
                to: spenderAddr || "—",
                amount: `0 ${tokenSymbol}`,
                category: "—",
                hash: txHash,
                status: "Failed",
                chainId: currentChainId
            });
        }
        showOpResult(el.revokeResult, "error", escapeHtml(message));
        showBanner("error", "Revocation Failed", message);
    } finally {
        setButtonBusy(el.revokeBtn, false, "Revoking...", "Revoke Allowance");
    }
}

// =====================================================================
// CAMPUS ACHIEVEMENT REWARDS (Steps 27 - 28)
// =====================================================================
function handlePreviewReward(event) {
    event.preventDefault();
    try {
        requireConnectedContract();
        const studentAddr = validateAddress(el.rewardStudentAddress.value, "student wallet");
        const category = el.rewardCategory.value;
        const amountWei = parsePositiveAmount(el.rewardAmount.value);

        pendingReward = {
            studentAddr,
            category,
            amountWei,
            amountLabel: formatCRS(amountWei)
        };

        el.previewStudent.textContent = studentAddr;
        el.previewCategory.textContent = category;
        el.previewAmount.textContent = pendingReward.amountLabel;
        el.rewardPreviewBox.classList.remove("hidden");
        showBanner("info", "Preview Ready", "Review the reward details and click Confirm Reward or Cancel.");
    } catch (error) {
        pendingReward = null;
        el.rewardPreviewBox.classList.add("hidden");
        showBanner("error", "Invalid Reward Details", parseBlockchainError(error));
    }
}

function handleCancelReward() {
    pendingReward = null;
    el.rewardPreviewBox.classList.add("hidden");
    showBanner("info", "Reward Cancelled", "No blockchain transaction was sent and no token balances were changed.");
}

async function handleConfirmReward() {
    if (!pendingReward) {
        showBanner("error", "No Reward Pending", "Please preview an achievement reward first.");
        return;
    }

    const reward = { ...pendingReward };
    let txHash = null;
    setButtonBusy(el.confirmRewardBtn, true, "Sending Reward...", "Confirm Reward");
    el.cancelRewardBtn.disabled = true;

    try {
        requireConnectedContract();
        const coordinatorBalance = await contract.balanceOf(currentAccount);
        if (coordinatorBalance < reward.amountWei) {
            throw new Error(
                `Insufficient coordinator balance. Available: ${formatCRS(coordinatorBalance)}, required: ${reward.amountLabel}.`
            );
        }

        showBanner("info", "Awaiting Confirmation", "Please confirm the achievement reward transaction in MetaMask.");
        const tx = await contract.transfer(reward.studentAddr, reward.amountWei);
        txHash = tx.hash;

        const receipt = await tx.wait();
        if (!receipt || receipt.status !== 1) {
            throw new Error("Achievement reward transaction reverted on-chain.");
        }

        const newCoordinatorBalance = await contract.balanceOf(currentAccount);
        el.walletBalance.textContent = formatCRS(newCoordinatorBalance);

        addHistoryEntry({
            type: "Achievement Reward",
            from: currentAccount,
            to: reward.studentAddr,
            amount: reward.amountLabel,
            category: reward.category,
            hash: txHash,
            status: "Confirmed",
            chainId: currentChainId
        });

        pendingReward = null;
        el.rewardPreviewBox.classList.add("hidden");
        el.rewardForm.reset();
        el.rewardAmount.value = "10";

        showBanner(
            "success",
            "Achievement Reward Distributed",
            `Sent ${reward.amountLabel} to ${shortenAddress(reward.studentAddr)} for "${reward.category}". Tx: ${shortenHash(txHash)}`
        );
    } catch (error) {
        const message = parseBlockchainError(error);
        if (txHash) {
            addHistoryEntry({
                type: "Achievement Reward",
                from: currentAccount || "—",
                to: reward.studentAddr,
                amount: reward.amountLabel,
                category: reward.category,
                hash: txHash,
                status: "Failed",
                chainId: currentChainId
            });
        }
        showBanner("error", "Reward Failed", message);
    } finally {
        setButtonBusy(el.confirmRewardBtn, false, "Sending Reward...", "Confirm Reward");
        el.cancelRewardBtn.disabled = false;
    }
}

// =====================================================================
// EVENT BINDINGS & INITIALIZATION
// =====================================================================
function init() {
    renderContractDisplay(SEPOLIA_CONTRACT_ADDRESS, SEPOLIA_CHAIN_ID);
    renderHistory();
    updateWalletUI();

    el.connectBtn.addEventListener("click", connectWallet);
    el.disconnectBtn.addEventListener("click", () => disconnectWallet());
    el.switchNetworkBtn.addEventListener("click", switchToSepolia);
    el.dismissBannerBtn.addEventListener("click", hideBanner);
    el.refreshBalanceBtn.addEventListener("click", refreshBalance);

    el.copyAddressBtn.addEventListener("click", async () => {
        if (!currentAccount) return;
        try {
            await navigator.clipboard.writeText(currentAccount);
            showBanner("info", "Copied", "Wallet address copied to clipboard.");
        } catch {
            showBanner("warning", "Copy Failed", "Please copy the wallet address manually.");
        }
    });

    // Achievement category & preset chips sync
    el.rewardCategory.addEventListener("change", () => {
        const selectedOption = el.rewardCategory.selectedOptions[0];
        const suggestedAmount = selectedOption?.dataset?.amount;
        if (suggestedAmount) {
            el.rewardAmount.value = suggestedAmount;
        }
    });

    document.querySelectorAll(".chip[data-preset]").forEach((chip) => {
        chip.addEventListener("click", () => {
            el.rewardCategory.value = chip.dataset.preset;
            el.rewardAmount.value = chip.dataset.amount;
        });
    });

    el.rewardForm.addEventListener("submit", handlePreviewReward);
    el.confirmRewardBtn.addEventListener("click", handleConfirmReward);
    el.cancelRewardBtn.addEventListener("click", handleCancelReward);

    el.transferForm.addEventListener("submit", handleTransfer);
    el.balanceLookupForm.addEventListener("submit", handleBalanceLookup);
    el.approveForm.addEventListener("submit", handleApprove);
    el.allowanceLookupForm.addEventListener("submit", handleAllowanceLookup);
    el.transferFromForm.addEventListener("submit", handleTransferFrom);
    el.revokeForm.addEventListener("submit", handleRevokeAllowance);

    el.clearHistoryBtn.addEventListener("click", () => {
        saveHistory([]);
        renderHistory();
        showBanner("info", "History Cleared", "Session transaction history has been cleared.");
    });
}

init();
