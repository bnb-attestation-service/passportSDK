import {useEffect, useRef, useCallback, useState} from 'react';
import Web3 from 'web3';
import {useCreate} from './useCreate';
import {DEFAULT_MAIN_URL, DEFAULT_URL, TIME_OUT} from "../config";
import { useWalletConnection, EnvType } from './useWalletConnection';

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
        web3,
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
     * Contract minting method using Web3.js
     */
    const mint = useCallback(
        async (mintArgs: MintArgs) => {
            if (!account) {
                throw new Error('No wallet account connected. Please connect wallet.');
            }

            if (!mintArgs.abi || !mintArgs.functionName || !Array.isArray(mintArgs.args)) {
                throw new Error('Contract call arguments are incorrect.');
            }

            if (!web3) {
                throw new Error('MetaMask or other Web3 wallet is not installed');
            }

            setLoading(true);

            try {
                // Use the shared Web3 instance
                if (!web3) {
                    throw new Error('Web3 instance not initialized');
                }

                // Parse and validate the request structure
                const [request, attestationType, inviteCode] = mintArgs.args;

                // Validate request structure
                if (!request || typeof request !== 'object') {
                    throw new Error('Invalid request structure');
                }

                // Create contract instance
                const contract = new web3.eth.Contract(mintArgs.abi, mintArgs.address);

                // Get current gas price
                const gasPrice = await web3.eth.getGasPrice();

                // Get account balance
                const balance = await web3.eth.getBalance(account);

                // Calculate transaction value in wei
                const value = mintArgs.value+'';

                // Prepare transaction parameters
                const txParams = {
                    from: account,
                    value: value
                };

                console.log('Minting args for estimation:', {
                    abi: mintArgs.abi,
                    address: mintArgs.address,
                    functionName: mintArgs.functionName,
                    args: { request, attestationType, inviteCode },
                    txParams: txParams
                });

                // Get gas estimate with a reasonable gas limit
                let gasEstimate;
                try {
                    gasEstimate = await contract.methods[mintArgs.functionName](
                        request,
                        attestationType,
                        inviteCode
                    ).estimateGas(txParams);
                } catch (error: any) {
                    console.error('Gas estimation failed:', error);
                    // Use a default gas limit if estimation fails
                    gasEstimate = 300000; // Default gas limit
                }
                 console.log('Gas Estimate:', gasEstimate)
                console.log('gasPrice:', gasPrice)
                console.log('balance:', balance)

                // Calculate total cost (gas * gasPrice + value)
                const totalCost = BigInt(gasEstimate) * BigInt(gasPrice) + BigInt(value);
                console.log('totalCost:', totalCost)

                // Check if user has enough balance
                if (BigInt(balance) < totalCost) {
                    throw new Error(`Insufficient funds. Required: ${web3.utils.fromWei(totalCost.toString(), 'ether')} ETH, Available: ${web3.utils.fromWei(balance, 'ether')} ETH`);
                }

                // Execute the transaction with gas estimate and price
                const tx = await contract.methods[mintArgs.functionName](
                    request,
                    attestationType,
                    inviteCode
                ).send({
                    ...txParams,
                    gas: Math.floor(Number(gasEstimate) * 1.1).toString(), // Add 10% buffer to gas estimate and convert to string
                    gasPrice: gasPrice.toString()
                });

                console.log('Transaction hash:', tx.transactionHash);
                setTxHash(tx.transactionHash);
                setIsConfirming(true);

                // Wait for transaction confirmation
                const receipt = await web3.eth.getTransactionReceipt(tx.transactionHash);
                console.log('Transaction receipt:', receipt);
                setIsConfirming(false);
                setIsConfirmed(true);
                setLoading(false);
                return receipt;

            } catch (err: any) {
                console.error('Mint transaction failed:', err);
                setLoading(false);
                setIsConfirming(false);

                // Enhanced error handling
                let errorMessage = 'Transaction failed';
                if (err.code === 4001) { // User rejected
                    errorMessage = 'Transaction was rejected by user';
                } else if (err.code === -32603) { // Insufficient funds
                    errorMessage = 'Insufficient funds for transaction';
                } else if (err.message?.includes('execution reverted')) {
                    errorMessage = `Transaction failed: ${err.message}`;
                } else if (err.message?.includes('gas required exceeds allowance')) {
                    errorMessage = 'Transaction failed: Gas limit too low';
                } else if (err.message?.includes('Insufficient funds')) {
                    errorMessage = err.message;
                }

                throw new Error(errorMessage);
            }
        },
        [account, web3]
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