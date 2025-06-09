import {useEffect, useRef, useCallback, useState} from 'react';
import Web3 from 'web3';
import {useCreate} from './useCreate';
import {DEFAULT_MAIN_URL, DEFAULT_URL, TIME_OUT} from "../config";
import {Contract, BrowserProvider, Eip1193Provider} from 'ethers';
import { parseContractError } from '../constants/errorCodes';

/**
 * Wallet provider interface
 * @interface WalletProvider
 * @property {boolean} [isMetaMask] - Whether it's a MetaMask wallet
 * @property {boolean} [isBitgetWallet] - Whether it's a Bitget wallet
 * @property {boolean} [isTokenPocket] - Whether it's a TokenPocket wallet
 * @property {Function} request - Request method
 * @property {Function} on - Event listener method
 * @property {Function} removeListener - Remove event listener method
 */
interface WalletProvider {
    isMetaMask?: boolean;
    isBitgetWallet?: boolean;
    isTokenPocket?: boolean;
    request: (args: { method: string; params?: any[] }) => Promise<any>;
    on: (event: string, callback: (...args: any[]) => void) => void;
    removeListener: (event: string, callback: (...args: any[]) => void) => void;
}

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
 * Extend Window interface with wallet-related properties
 */
declare global {
    interface Window {
        okxwallet?: WalletProvider;
        bitkeep?: WalletProvider;
        ethereum?: WalletProvider;
    }
}

/**
 * BSC Testnet configuration parameters
 * @constant
 */
const BSC_TESTNET_PARAMS = {
    chainId: '0x61',
    chainName: 'Binance Smart Chain Testnet',
    rpcUrls: ['https://data-seed-prebsc-1-s1.bnbchain.org:8545'],
    nativeCurrency: {name: 'Binance Coin', symbol: 'tBNB', decimals: 18},
    blockExplorerUrls: ['https://testnet.bscscan.com']
};

/**
 * Get injected wallet provider
 * Checks in order: MetaMask, OKX, BitKeep, Bitget, TokenPocket, generic ethereum
 * 
 * @returns {WalletProvider | null} Wallet provider instance or null
 */
function getInjectedProvider(): WalletProvider | null {
    if (window.ethereum?.isMetaMask) return window.ethereum;
    if (window.okxwallet) return window.okxwallet;
    if (window.bitkeep) return window.bitkeep;
    if (window.ethereum?.isBitgetWallet) return window.ethereum;
    if (window.ethereum?.isTokenPocket) return window.ethereum;
    if (window.ethereum) return window.ethereum;
    return null;
}

/**
 * Switch to BSC Testnet
 * If chain doesn't exist, attempt to add it
 * 
 * @param {WalletProvider} provider - Wallet provider instance
 * @throws {Error} When switching or adding chain fails
 */
async function switchToBscTestnet(provider: WalletProvider): Promise<void> {
    try {
        await provider.request({
            method: 'wallet_switchEthereumChain',
            params: [{chainId: BSC_TESTNET_PARAMS.chainId}]
        });
    } catch (switchError: any) {
        if (switchError.code === 4902) {
            try {
                await provider.request({
                    method: 'wallet_addEthereumChain',
                    params: [BSC_TESTNET_PARAMS]
                });
            } catch (addError: any) {
                console.error('Failed to add BSC Testnet:', addError);
                throw new Error('Failed to add Binance Smart Chain Testnet. Please add it manually in your wallet.');
            }
        } else {
            console.error('Failed to switch chain:', switchError);
            throw new Error('Failed to switch chain. Please switch manually in your wallet.');
        }
    }
}

/**
 * Environment type
 * @typedef {'mainnet' | 'testnet'} EnvType
 */
type EnvType = 'mainnet' | 'testnet';

/**
 * usePassportAttention Hook input parameters
 * @interface UsePassportAttentionProps
 * @property {string} address - Contract address
 * @property {number} inviteCode - Invite code
 * @property {EnvType} [env='testnet'] - Environment type
 */
interface UsePassportAttentionProps {
    address: string;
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
 * @property {Web3 | null} web3 - Web3 instance
 * @property {string | null} txHash - Transaction hash
 * @property {boolean} isConfirmed - Whether transaction is confirmed
 * @property {Function} connect - Function to connect wallet
 * @property {boolean} isConnected - Whether wallet is connected
 */
interface UsePassportAttentionReturn {
    loaded: boolean;
    handleMint: (type: string) => Promise<any>;
    isLoading: boolean;
    account: string | null;
    web3: Web3 | null;
    txHash: string | null;
    isConfirmed: boolean;
    connect: () => Promise<string>;
    isConnected: boolean;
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
 *   address: '0x...',
 *   inviteCode: 123,
 *   env: 'testnet'
 * });
 */
export function usePassportAttention({
    address,
    inviteCode,
    env = 'testnet'
}: UsePassportAttentionProps): UsePassportAttentionReturn {
    const src = env === 'testnet' ? DEFAULT_URL : DEFAULT_MAIN_URL;
    const [web3, setWeb3] = useState<Web3 | null>(null);
    const {iframeRef, loaded} = useCreate({timeout: TIME_OUT, src});
    const pendingCalls = useRef<Record<string, any>>({});
    const requestCounter = useRef(0);
    const [loading, setLoading] = useState<boolean>(false);
    const [account, setAccount] = useState<string | null>(null);
    const [txHash, setTxHash] = useState<string | null>(null);
    const [isConfirming, setIsConfirming] = useState(false);
    const [isConfirmed, setIsConfirmed] = useState(false);

    // Initialize web3
    useEffect(() => {
        const provider = getInjectedProvider();
        if (provider && !web3) {
            setWeb3(new Web3(provider as any));
        }
    }, [web3]);

    // Listen for account and chain changes
    useEffect(() => {
        const provider = getInjectedProvider();
        if (!provider) return;

        const handleAccountsChanged = (accounts: string[]) => {
            console.log('Accounts changed:', accounts);
            setAccount(accounts[0] || null);
            const currentProvider = getInjectedProvider();
            if (currentProvider) setWeb3(new Web3(currentProvider));
        };

        const handleChainChanged = (chainId: string) => {
            console.log('Chain changed:', chainId);
            const currentProvider = getInjectedProvider();
            if (currentProvider) setWeb3(new Web3(currentProvider));
        };

        const handleDisconnect = (error: any) => {
            console.log('Disconnected:', error);
            setAccount(null);
            setWeb3(null);
        };

        // Get initial account
        if (!account) {
            provider.request({method: 'eth_accounts'})
                .then((accounts: string[]) => {
                    if (accounts?.length > 0) setAccount(accounts[0]);
                })
                .catch(console.error);
        }

        provider.on('accountsChanged', handleAccountsChanged);
        provider.on('chainChanged', handleChainChanged);
        provider.on('disconnect', handleDisconnect);

        return () => {
            provider.removeListener('accountsChanged', handleAccountsChanged);
            provider.removeListener('chainChanged', handleChainChanged);
            provider.removeListener('disconnect', handleDisconnect);
        };
    }, [web3, account]);

    /**
     * Connect wallet
     * Includes switching chain and requesting account
     * 
     * @returns {Promise<string>} Connected account address
     * @throws {Error} When connection fails
     */
    const connect = useCallback(async (): Promise<string> => {
        const provider = getInjectedProvider();
        if (!provider) {
            throw new Error('Please install a wallet extension like MetaMask, OKX, Bitget, TokenPocket, etc.');
        }

        try {
            await switchToBscTestnet(provider);
            const accounts = await provider.request({method: 'eth_requestAccounts'});
            
            if (!accounts?.length) {
                throw new Error('No account found in your wallet. Please create or import an account.');
            }

            setAccount(accounts[0]);
            if (!web3 || web3.currentProvider !== provider) {
                setWeb3(new Web3(provider));
            }

            return accounts[0];
        } catch (err: any) {
            console.error('Wallet connection error:', err);
            if (err.code === 4001) {
                throw new Error('User rejected wallet connection or wallet has no account. Please unlock your wallet and ensure you have at least one account.');
            }
            throw err;
        }
    }, [web3]);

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
     * 
     * @template T
     * @param {string} type - Verification type
     * @returns {Promise<T>} Verification result
     * @throws {Error} When call fails
     */
    const callVerify = useCallback(
        async <T = any>(type: string): Promise<T> => {
            if (!iframeRef.current?.contentWindow) {
                throw new Error('Iframe not initialized');
            }
            if (!loaded) {
                throw new Error('Iframe not loaded yet');
            }

            const requestId = `req_${Date.now()}_${requestCounter.current++}`;
            return new Promise<T>((resolve, reject) => {
                const timeoutId = window.setTimeout(() => {
                    delete pendingCalls.current[requestId];
                    reject(new Error(`Call timed out (${TIME_OUT}ms)`));
                }, TIME_OUT);

                pendingCalls.current[requestId] = {resolve, reject, timeoutId};
                iframeRef.current!.contentWindow!.postMessage(
                    {requestId, method: 'mint', args: [type, address, inviteCode]},
                    '*'
                );
            });
        },
        [loaded, iframeRef, address, inviteCode]
    );

    /**
     * Contract minting method
     * Uses ethers.js to call contract method
     * 
     * @param {MintArgs} mintArgs - Minting parameters
     * @returns {Promise<any>} Transaction receipt
     * @throws {Error} When minting fails
     */
    const mint = useCallback(
        async (mintArgs: MintArgs) => {
            if (!web3) {
                throw new Error('Web3 is not initialized. Please connect wallet.');
            }
            if (!account) {
                throw new Error('No wallet account connected. Please connect wallet.');
            }

            if (!mintArgs.abi || !mintArgs.functionName || !Array.isArray(mintArgs.args)) {
                throw new Error('Contract call arguments are incorrect.');
            }

            setLoading(true);
            let contract: Contract | undefined;

            try {
                const injectedProvider = getInjectedProvider();
                if (!injectedProvider) {
                    throw new Error('No wallet provider found to connect with ethers.js.');
                }

                const provider = new BrowserProvider(injectedProvider);
                const signer = await provider.getSigner(account);
                contract = new Contract(mintArgs.address, mintArgs.abi, signer);

                console.log('Executing contract method:', mintArgs.functionName, ...mintArgs.args);
                const tx = await contract[mintArgs.functionName](...mintArgs.args, {
                    value: mintArgs.value || 0,
                });

                console.log('Transaction hash:', tx.hash);
                setTxHash(tx.hash);
                setIsConfirming(true);

                const receipt = await tx.wait();
                console.log('Transaction receipt:', receipt);
                setIsConfirming(false);
                setIsConfirmed(true);
                setLoading(false);
                return receipt;

            } catch (err: any) {
                console.error('Mint transaction failed:', err);
                setLoading(false);
                const errorMessage = await parseContractError(err, contract);
                throw new Error(`Transaction failed: ${errorMessage}`);
            }
        },
        [web3, account]
    );

    /**
     * Handle minting process
     * Includes connecting wallet, verification, and minting
     * 
     * @param {string} type - Minting type
     * @returns {Promise<any>} Transaction receipt
     * @throws {Error} When minting process fails
     */
    const handleMint = async (type: string) => {
        setLoading(true);
        try {
            if (!account) {
                await connect();
                if (!account || !web3) {
                    throw new Error('Wallet not connected or initialized after attempt.');
                }
            }

            if (!loaded) {
                throw new Error('Iframe not loaded yet');
            }

            const res = await callVerify(type);
            if (res.abi && res.functionName && Array.isArray(res.args)) {
                const receipt = await mint(res);
                setLoading(false);
                return receipt;
            } else {
                throw new Error('Contract parameters received from iframe are incorrect.');
            }
        } catch (e: any) {
            console.error('Handle mint process failed:', e);
            setLoading(false);
            throw e;
        }
    };

    return {
        loaded,
        handleMint,
        isLoading: loading || isConfirming,
        account,
        web3,
        txHash,
        isConfirmed,
        connect,
        isConnected: !!account
    };
}