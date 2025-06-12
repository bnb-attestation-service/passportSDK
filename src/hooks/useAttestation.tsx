import {useEffect, useRef, useCallback, useState} from 'react';
import {ethers} from 'ethers';
import {useCreate} from './useCreate';
import {DEFAULT_MAIN_URL, DEFAULT_URL, TIME_OUT} from "../config";
import { useWalletConnection, EnvType } from './useWalletConnection';
import { ERROR_CODES } from '../constants/errorCodes';

/**
 * Minting parameters interface
 * @interface MintArgs
 * @property {any[]} abi - Contract ABI
 * @property {string} address - Contract address
 * @property {string} functionName - Function name
 * @property {any[]} args - Function arguments
 * @property {number} [value] - Amount of ETH to send
 */
interface MintArgs {
    abi: any[];
    address: string;
    functionName: string;
    args: any[];
    value?: number;
}

/**
 * usePassportAttention Hook input parameters
 * @interface UsePassportAttentionProps
 * @property {number} inviteCode - Invite code
 * @property {EnvType} [env='testnet'] - Environment type
 */
interface UsePassportAttentionProps {
    inviteCode: number;
    env?: EnvType;
}

/**
 * usePassportAttention Hook return value
 * @interface UsePassportAttentionReturn
 * @property {boolean} loaded - Whether iframe is loaded
 * @property {Function} handleMint - Function to handle minting
 * @property {boolean} isLoading - Whether loading is in progress
 * @property {string | null} account - Currently connected account address
 * @property {string | null} txHash - Transaction hash
 * @property {boolean} isConfirmed - Whether transaction is confirmed
 * @property {Function} connect - Function to connect wallet
 * @property {boolean} isConnected - Whether wallet is connected
 * @property {string} currentNetwork - Currently connected network
 * @property {boolean} isCorrectNetwork - Whether the connected network is correct
 * @property {Function} onAccountChange - Callback for account changes
 * @property {Function} onNetworkChange - Callback for network changes
 * @property {Function} onDisconnect - Callback for wallet disconnection
 */
interface UsePassportAttentionReturn {
    loaded: boolean;
    handleMint: (type: string) => Promise<any>;
    isLoading: boolean;
    account: string | null;
    txHash: string | null;
    isConfirmed: boolean;
    connect: () => Promise<string>;
    isConnected: boolean;
    currentNetwork: string;
    isCorrectNetwork: boolean;
    onAccountChange: (callback: (account: string | null) => void) => void;
    onNetworkChange: (callback: (network: string) => void) => void;
    onDisconnect: (callback: () => void) => void;
}

// Add type declaration for window.ethereum
declare global {
    interface Window {
        // @ts-ignore
        ethereum: any;
    }
}

/**
 * Passport Attention Hook
 * Handles wallet connection, chain switching, and minting operations
 *
 * @param {UsePassportAttentionProps} props - Hook parameters
 * @returns {UsePassportAttentionReturn} Hook return value
 *
 * @example
 * const {
 *   handleMint,
 *   isLoading,
 *   account,
 *   connect,
 *   isConnected
 * } = usePassportAttention({
 *   inviteCode: 123,
 *   env: 'testnet'
 * });
 */
export function usePassportAttention({
    inviteCode,
    env = 'testnet'
}: UsePassportAttentionProps): UsePassportAttentionReturn {
    const src = env === 'testnet' ? DEFAULT_URL : DEFAULT_MAIN_URL;
    const {iframeRef, loaded} = useCreate({timeout: TIME_OUT, src});
    const pendingCalls = useRef<Record<string, any>>({});
    const requestCounter = useRef(0);
    const [loading, setLoading] = useState<boolean>(false);
    const [txHash, setTxHash] = useState<string | null>(null);
    const [isConfirming, setIsConfirming] = useState(false);
    const [isConfirmed, setIsConfirmed] = useState(false);
    const accountChangeCallbacks = useRef<((account: string | null) => void)[]>([]);
    const networkChangeCallbacks = useRef<((network: string) => void)[]>([]);
    const disconnectCallbacks = useRef<(() => void)[]>([]);

    const {
        provider,
        account,
        currentNetwork,
        isCorrectNetwork,
        connect,
        isConnected
    } = useWalletConnection(env);

    // Listen for message events
    useEffect(() => {
        function handleMessage(event: MessageEvent) {
            if (event.source !== iframeRef.current?.contentWindow) return;
            const msg = event.data;
            if (!msg || typeof msg !== 'object') return;

            const {requestId, result, error} = msg;
            const call = pendingCalls.current[requestId];
            if (!call) return;

            clearTimeout(call.timeoutId);
            delete pendingCalls.current[requestId];

            if (error) {
                call.reject(new Error(error));
            } else {
                call.resolve(result);
            }
        }

        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, [iframeRef]);

    /**
     * Call verification method
     * Sends message through iframe and waits for response
     */
    const callVerify = useCallback(
        async <T = any>(type: string): Promise<T> => {
            if (!iframeRef.current?.contentWindow) {
                throw new Error('Iframe not initialized');
            }
            if (!loaded) {
                throw new Error('Iframe not loaded yet');
            }
            if (!account) {
                throw new Error('No wallet connected');
            }

            const requestId = `req_${Date.now()}_${requestCounter.current++}`;
            return new Promise<T>((resolve, reject) => {
                const timeoutId = window.setTimeout(() => {
                    delete pendingCalls.current[requestId];
                    reject(new Error(`Call timed out (${TIME_OUT}ms)`));
                }, TIME_OUT);

                pendingCalls.current[requestId] = {resolve, reject, timeoutId};
                iframeRef.current!.contentWindow!.postMessage(
                    {requestId, method: 'mint', args: [type, account, inviteCode]},
                    '*'
                );
            });
        },
        [loaded, iframeRef, account, inviteCode]
    );

    /**
     * Contract minting method using ethers.js
     */
    const mint = useCallback(
        async (mintArgs: MintArgs) => {
            let ethersContract;
            if (!account) {
                throw new Error('No wallet account connected. Please connect wallet.');
            }

            if (!mintArgs.abi || !mintArgs.functionName || !Array.isArray(mintArgs.args)) {
                throw new Error('Contract call arguments are incorrect.');
            }

            if (!provider) {
                throw new Error('Ethers provider not initialized. MetaMask or other wallet is not installed or connected.');
            }

            setLoading(true);

            try {
                // Get ethers provider and signer from web3 provider
                const ethersProvider = new ethers.BrowserProvider(provider as any);
                const signer = await ethersProvider.getSigner();

                // Create ethers contract instance with signer
                  ethersContract = new ethers.Contract(mintArgs.address, mintArgs.abi, signer);
                
                // Parse and validate the request structure
                const [request, attestationType, inviteCode] = mintArgs.args;

                // Validate request structure
                if (!request || typeof request !== 'object') {
                    throw new Error('Invalid request structure');
                }

                // Get current gas price
                const feeData = await ethersProvider.getFeeData();
                const gasPrice = feeData.gasPrice || BigInt(0); // Use gasPrice from feeData, fallback to 0

                // Get account balance
                const balance = await ethersProvider.getBalance(account);

                // Calculate transaction value in wei (using ethers.js parseEther)
                const value = (mintArgs.value) as any;

                // Prepare transaction overrides for ethers.js
                const txOverrides: ethers.Overrides = {
                    from: account,
                    value: value
                };


                // Get gas estimate with a reasonable gas limit
                let gasEstimate;
                try {
                    // Use ethers contract to estimate gas
                    gasEstimate = await ethersContract[mintArgs.functionName].estimateGas(
                        request,
                        attestationType,
                        inviteCode,
                        txOverrides
                    );
                } catch (error: any) {
                    throw new Error(error)
                    // let parsedError = null;
                    // if (error.data && ethersContract.interface) {
                    //     try {
                    //         parsedError = ethersContract.interface.parseError(error.data);
                    //     } catch (e) {
                    //         console.log("Failed to parse estimation error data with ethers.js:", e);
                    //     }
                    // }
                    //
                    // if (parsedError) {
                    //     throw new Error(`Transaction estimation failed: Contract reverted with ${parsedError.name}`);
                    // } else {
                    //     // Fallback for non-ethers errors or unparsed errors
                    //     throw new Error(error.shortMessage || error.message || 'Gas estimation failed: Internal EVM error or insufficient funds for estimation.');
                    // }
                }
                
                console.log('Gas Estimate:', gasEstimate); // gasEstimate is BigInt
                console.log('gasPrice:', gasPrice); // gasPrice is BigInt
                console.log('balance:', balance); // balance is BigInt

                // Calculate total cost (gas * gasPrice + value)
                const totalCost = gasEstimate * gasPrice + value;
                console.log('totalCost:', totalCost); // totalCost is BigInt

                // Check if user has enough balance
                if (balance < totalCost) {
                    throw new Error(`Insufficient funds. Required: ${ethers.formatEther(totalCost)} ETH, Available: ${ethers.formatEther(balance)} ETH`);
                }

                // Execute the transaction with gas estimate and price using ethers.js
                const txResponse = await ethersContract[mintArgs.functionName](
                    request,
                    attestationType,
                    inviteCode,
                    {
                        ...txOverrides,
                        gasLimit: Math.floor(Number(gasEstimate) * 1.1), // gasLimit expects number or BigIntish
                        gasPrice: gasPrice // gasPrice expects BigInt or BigIntish
                    }
                );

                console.log('Transaction response:', txResponse);
                setTxHash(txResponse.hash); // ethers.js txResponse has .hash
                setIsConfirming(true);

                // Wait for transaction confirmation
                const receipt = await txResponse.wait(); // ethers.js txResponse has .wait()
                console.log('Transaction receipt:', receipt); // ethers.js receipt
                setIsConfirming(false);
                setIsConfirmed(true);
                return receipt;

            } catch (error: any) {
                // console.error("Minting failed:", err);
                setLoading(false);
                setIsConfirming(false);
                setIsConfirmed(false);
                // Handle specific error codes if needed, for now re-throw general error
                let parsedError = null;
                if (error.data && ethersContract && ethersContract.interface) {
                    try {
                        parsedError = ethersContract.interface.parseError(error.data);
                    } catch (e) {
                        console.log("Failed to parse estimation error data with ethers.js:", e);
                    }
                }

                if (parsedError) {
                    throw new Error(`Transaction estimation failed: Contract reverted with ${parsedError.name}`);
                } else {
                    // Fallback for non-ethers errors or unparsed errors
                    throw new Error(error.shortMessage || error.message || 'Gas estimation failed: Internal EVM error or insufficient funds for estimation.');
                }
            } finally {
                setLoading(false);
            }
        },
        [account, provider]
    );

    /**
     * Handle minting process
     * Includes connecting wallet, verification, and minting
     */
    const handleMint = async (type: string) => {
        setLoading(true);
        try {
            if (!account) {
                await connect();
                if (!account) {
                    throw new Error('Wallet not connected or initialized after attempt.');
                }
            }

            if (!loaded) {
                throw new Error('Iframe not loaded yet');
            }

            // Get verification data from iframe
            const res = await callVerify(type);
            console.log('Verification response:', res);

            if (!res.abi || !res.functionName || !Array.isArray(res.args)) {
                throw new Error('Invalid contract parameters received from iframe');
            }

            // Validate the request structure
            const [request, attestationType, inviteCode] = res.args;
            if (!request || !request.schema || !request.data || !request.signature) {
                throw new Error('Invalid request structure received from iframe');
            }

            // Log the complete request for debuggin

            const receipt = await mint({
                ...res,
                args: [request, attestationType, inviteCode]
            });

            setLoading(false);
            return receipt;
        } catch (e: any) {
            console.error('Handle mint process failed:', e);
            setLoading(false);
            throw e;
        }
    };

    // Add callback registration methods
    const onAccountChange = useCallback((callback: (account: string | null) => void) => {
        accountChangeCallbacks.current.push(callback);
        // Immediately call with current account if connected
        if (account) {
            try {
                callback(account);
            } catch (error) {
                console.error('Error in account change callback:', error);
            }
        }
    }, [account]);

    const onNetworkChange = useCallback((callback: (network: string) => void) => {
        networkChangeCallbacks.current.push(callback);
        // Immediately call with current network
        if (currentNetwork) {
            try {
                callback(currentNetwork);
            } catch (error) {
                console.error('Error in network change callback:', error);
            }
        }
    }, [currentNetwork]);

    const onDisconnect = useCallback((callback: () => void) => {
        disconnectCallbacks.current.push(callback);
    }, []);

    return {
        loaded,
        handleMint,
        isLoading: loading || isConfirming,
        account,
        txHash,
        isConfirmed,
        connect,
        isConnected,
        currentNetwork,
        isCorrectNetwork,
        onAccountChange,
        onNetworkChange,
        onDisconnect
    };
}