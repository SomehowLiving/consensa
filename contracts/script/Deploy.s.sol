// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {ConsensusVoting} from "../src/ConsensusVoting.sol";

/// @notice Deploys ConsensusVoting to whichever network `--rpc-url` points at.
///         Reads every parameter from the environment so the same script runs
///         unmodified against testnet and mainnet — see ../../.env.example.
///
/// Usage (testnet):
///   forge script script/Deploy.s.sol:Deploy \
///     --rpc-url somnia_testnet --broadcast --private-key $DEPLOYER_KEY
contract Deploy is Script {
    function run() external returns (ConsensusVoting cv) {
        address signerQuant = vm.envAddress("SIGNER_QUANT_ADDRESS");
        address signerAiA = vm.envAddress("SIGNER_AI_A_ADDRESS");
        address signerAiB = vm.envAddress("SIGNER_AI_B_ADDRESS");
        address executor = vm.envAddress("EXECUTOR_ADDRESS");
        address owner = vm.envOr("OWNER_ADDRESS", msg.sender);

        uint8 threshold = uint8(vm.envOr("CONSENSUS_THRESHOLD", uint256(2)));
        uint64 commitPeriod = uint64(vm.envOr("COMMIT_PERIOD_SECONDS", uint256(120)));
        uint64 revealPeriod = uint64(vm.envOr("REVEAL_PERIOD_SECONDS", uint256(120)));

        console.log("Deploying ConsensusVoting");
        console.log("  signer[quant] =", signerQuant);
        console.log("  signer[ai-a]  =", signerAiA);
        console.log("  signer[ai-b]  =", signerAiB);
        console.log("  executor      =", executor);
        console.log("  owner         =", owner);
        console.log("  threshold     =", threshold);

        vm.startBroadcast();
        cv = new ConsensusVoting(
            [signerQuant, signerAiA, signerAiB], threshold, commitPeriod, revealPeriod, executor, owner
        );
        vm.stopBroadcast();

        console.log("ConsensusVoting deployed at", address(cv));
    }
}
