const { ethers } = require("hardhat");
const deployments = require("../deployments.json");

async function main() {
    const [signer] = await ethers.getSigners();
    console.log("Performing single-hop swap with account:", signer.address);

    const router = await ethers.getContractAt("IUniswapV2Router02", deployments.router);
    const tokenA = await ethers.getContractAt("TestERC20", deployments.tokenA);
    const tokenB = await ethers.getContractAt("TestERC20", deployments.tokenB);

    const amountIn = ethers.parseUnits("100", 18); // 100 Token A
    const path = [deployments.tokenA, deployments.tokenB];
    const deadline = Math.floor(Date.now() / 1000) + 60 * 10;

    // Approve router
    console.log(`Approving router to spend ${ethers.formatUnits(amountIn, 18)} TKNA...`);
    await (await tokenA.approve(deployments.router, amountIn)).wait();

    // Check balances before swap
    const balanceABefore = await tokenA.balanceOf(signer.address);
    const balanceBBefore = await tokenB.balanceOf(signer.address);
    console.log(`\n--- Balances Before Swap ---`);
    console.log(`TokenA Balance: ${ethers.formatUnits(balanceABefore, 18)}`);
    console.log(`TokenB Balance: ${ethers.formatUnits(balanceBBefore, 18)}`);
    
    // Get expected amount out
    const amountsOut = await router.getAmountsOut(amountIn, path);
    const amountOutMin = amountsOut[1];
    console.log(`\nSwapping ${ethers.formatUnits(amountIn, 18)} TKNA for at least ${ethers.formatUnits(amountOutMin, 18)} TKNB...`);


    // Perform swap
    const tx = await router.swapExactTokensForTokens(
        amountIn,
        amountOutMin, // amountOutMin
        path,
        signer.address,
        deadline
    );
    await tx.wait();
    console.log("Swap successful. Tx hash:", tx.hash);

    // Check balances after swap
    const balanceAAfter = await tokenA.balanceOf(signer.address);
    const balanceBAfter = await tokenB.balanceOf(signer.address);
    console.log(`\n--- Balances After Swap ---`);
    console.log(`TokenA Balance: ${ethers.formatUnits(balanceAAfter, 18)}`);
    console.log(`TokenB Balance: ${ethers.formatUnits(balanceBAfter, 18)}`);

    console.log(`\nChange in TokenA: -${ethers.formatUnits(balanceABefore - balanceAAfter, 18)}`);
    console.log(`Change in TokenB: +${ethers.formatUnits(balanceBAfter - balanceBBefore, 18)}`);
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
