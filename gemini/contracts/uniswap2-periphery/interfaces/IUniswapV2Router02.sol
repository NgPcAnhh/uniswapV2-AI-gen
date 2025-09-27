// SPDX-License-Identifier: MIT
pragma solidity >=0.6.2;

import './IUniswapV2Router01.sol';

interface IUniswapV2Router02 is IUniswapV2Router01 {
    // This interface is intentionally left blank to inherit from IUniswapV2Router01
    // The actual contract will implement additional functions for removing liquidity and supporting fee-on-transfer tokens
}
