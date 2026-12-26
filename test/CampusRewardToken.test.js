const { expect } = require("chai");
const { ethers } = require("hardhat");

async function expectRevert(txPromise, description) {
    let reverted = false;
    try {
        const tx = await txPromise;
        await tx.wait();
    } catch (error) {
        reverted = true;
    }
    expect(reverted, `Expected transaction to revert: ${description}`).to.equal(true);
}

describe("CampusRewardToken (CRS)", function () {
    let token;
    let owner;
    let accountB;
    let accountC;
    const INITIAL_SUPPLY = ethers.parseUnits("1000000", 18);

    beforeEach(async function () {
        [owner, accountB, accountC] = await ethers.getSigners();
        const Token = await ethers.getContractFactory("CampusRewardToken");
        token = await Token.deploy();
        await token.waitForDeployment();
    });

    it("1. Token name should be Campus Reward System", async function () {
        expect(await token.name()).to.equal("Campus Reward System");
    });

    it("2. Token symbol should be CRS", async function () {
        expect(await token.symbol()).to.equal("CRS");
    });

    it("3. Decimal value should be 18", async function () {
        expect(await token.decimals()).to.equal(18n);
    });

    it("4. Total supply should be 1,000,000 CRS", async function () {
        expect(await token.totalSupply()).to.equal(INITIAL_SUPPLY);
    });

    it("5. Deployer should receive the entire initial supply", async function () {
        expect(await token.balanceOf(owner.address)).to.equal(INITIAL_SUPPLY);
    });

    it("6. Tokens can be transferred between wallets", async function () {
        const amount = ethers.parseUnits("100", 18);

        const tx = await token.transfer(accountB.address, amount);
        await tx.wait();

        expect(await token.balanceOf(owner.address)).to.equal(INITIAL_SUPPLY - amount);
        expect(await token.balanceOf(accountB.address)).to.equal(amount);
    });

    it("7. Transfers exceeding the available balance are rejected", async function () {
        const excessiveAmount = ethers.parseUnits("10", 18);
        const ownerBalanceBefore = await token.balanceOf(owner.address);
        const accountBBalanceBefore = await token.balanceOf(accountB.address);

        await expectRevert(
            token.connect(accountB).transfer(accountC.address, excessiveAmount),
            "transfer exceeding balance"
        );

        expect(await token.balanceOf(owner.address)).to.equal(ownerBalanceBefore);
        expect(await token.balanceOf(accountB.address)).to.equal(accountBBalanceBefore);
    });

    it("8. Token approval works", async function () {
        const approveAmount = ethers.parseUnits("50", 18);

        const tx = await token.approve(accountB.address, approveAmount);
        await tx.wait();

        expect(await token.allowance(owner.address, accountB.address)).to.equal(approveAmount);
    });

    it("9. Delegated transfer (transferFrom) works", async function () {
        const approveAmount = ethers.parseUnits("50", 18);
        const transferAmount = ethers.parseUnits("30", 18);

        await (await token.approve(accountB.address, approveAmount)).wait();
        await (
            await token.connect(accountB).transferFrom(owner.address, accountC.address, transferAmount)
        ).wait();

        expect(await token.balanceOf(owner.address)).to.equal(INITIAL_SUPPLY - transferAmount);
        expect(await token.balanceOf(accountC.address)).to.equal(transferAmount);
        expect(await token.allowance(owner.address, accountB.address)).to.equal(
            approveAmount - transferAmount
        );
    });

    it("10. Transfers exceeding the approved allowance are rejected", async function () {
        const approveAmount = ethers.parseUnits("20", 18);
        const excessiveAmount = ethers.parseUnits("21", 18);

        await (await token.approve(accountB.address, approveAmount)).wait();

        await expectRevert(
            token.connect(accountB).transferFrom(owner.address, accountC.address, excessiveAmount),
            "transferFrom exceeding allowance"
        );

        expect(await token.balanceOf(owner.address)).to.equal(INITIAL_SUPPLY);
        expect(await token.balanceOf(accountC.address)).to.equal(0n);
        expect(await token.allowance(owner.address, accountB.address)).to.equal(approveAmount);
    });

    it("11. Allowance can be revoked", async function () {
        const approveAmount = ethers.parseUnits("50", 18);

        await (await token.approve(accountB.address, approveAmount)).wait();
        expect(await token.allowance(owner.address, accountB.address)).to.equal(approveAmount);

        await (await token.approve(accountB.address, 0n)).wait();
        expect(await token.allowance(owner.address, accountB.address)).to.equal(0n);
    });
});
