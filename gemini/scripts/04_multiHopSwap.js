const { ethers } = require("hardhat");
const deployments = require("../deployments.json");

async function main() {
    const [signer] = await ethers.getSigners();
    console.log("Performing multi-hop swap (A -> B -> C) with account:", signer.address);

    const router = await ethers.getContractAt("IUniswapV2Router02", deployments.router);
    const tokenA = await ethers.getContractAt("TestERC20", deployments.tokenA);
    const tokenC = await ethers.getContractAt("TestERC20", deployments.tokenC);

    const amountIn = ethers.parseUnits("500", 18); // 500 Token A
    // Path: TokenA -> TokenB -> TokenC
    const path = [deployments.tokenA, deployments.tokenB, deployments.tokenC];
    const deadline = Math.floor(Date.now() / 1000) + 60 * 10;

    // Approve router
    console.log(`Approving router to spend ${ethers.formatUnits(amountIn, 18)} TKNA...`);
    await (await tokenA.approve(deployments.router, amountIn)).wait();

    // Check balances before swap
    const balanceABefore = await tokenA.balanceOf(signer.address);
    const balanceCBefore = await tokenC.balanceOf(signer.address);
    console.log(`\n--- Balances Before Swap ---`);
    console.log(`TokenA Balance: ${ethers.formatUnits(balanceABefore, 18)}`);
    console.log(`TokenC Balance: ${ethers.formatUnits(balanceCBefore, 18)}`);

    // Get expected amount out
    const amountsOut = await router.getAmountsOut(amountIn, path);
    const amountOutMin = amountsOut[amountsOut.length - 1]; // The final output amount
    console.log(`\nSwapping ${ethers.formatUnits(amountIn, 18)} TKNA for at least ${ethers.formatUnits(amountOutMin, 18)} TKNC...`);

    // Perform swap
    const tx = await router.swapExactTokensForTokens(
        amountIn,
        amountOutMin,
        path,
        signer.address,
        deadline
    );
    await tx.wait();
    console.log("Multi-hop swap successful. Tx hash:", tx.hash);

    // Check balances after swap
    const balanceAAfter = await tokenA.balanceOf(signer.address);
    const balanceCAfter = await tokenC.balanceOf(signer.address);
    console.log(`\n--- Balances After Swap ---`);
    console.log(`TokenA Balance: ${ethers.formatUnits(balanceAAfter, 18)}`);
    console.log(`TokenC Balance: ${ethers.formatUnits(balanceCAfter, 18)}`);

    console.log(`\nChange in TokenA: -${ethers.formatUnits(balanceABefore - balanceAAfter, 18)}`);
    console.log(`Change in TokenC: +${ethers.formatUnits(balanceCAfter - balanceCBefore, 18)}`);
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
