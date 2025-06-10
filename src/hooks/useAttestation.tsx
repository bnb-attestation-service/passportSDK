import {useEffect, useRef, useCallback, useState} from 'react';
import Web3 from 'web3';
import {useCreate} from './useCreate';
import {DEFAULT_MAIN_URL, DEFAULT_URL, TIME_OUT} from "../config";
import {Contract, BrowserProvider, Eip1193Provider} from 'ethers';
import { parseContractError } from '../constants/errorCodes';

/**
 * Network configuration
 */
const NETWORKS = {
    mainnet: {
        chainId: '0x38', // 56 in hex
        chainName: 'BNB Smart Chain',
        nativeCurrency: {
            name: 'BNB',
            symbol: 'BNB',
            decimals: 18
        },
        rpcUrls: ['https://bsc-dataseed.binance.org/'],
        blockExplorerUrls: ['https://bscscan.com/']
    },
    testnet: {
        chainId: '0x61', // 97 in hex
        chainName: 'BNB Smart Chain Testnet',
        nativeCurrency: {
            name: 'BNB',
            symbol: 'BNB',
            decimals: 18
        },
        rpcUrls: ['https://data-seed-prebsc-1-s1.bnbchain.org:8545'],
        blockExplorerUrls: ['https://testnet.bscscan.com']
    }
};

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
 * Switch to specified network
 * @param {WalletProvider} provider - Wallet provider instance
 * @param {EnvType} env - Environment type
 * @throws {Error} When switching or adding chain fails
 */
async function switchToNetwork(provider: WalletProvider, env: EnvType): Promise<void> {
    const networkConfig = NETWORKS[env];
    
    try {
        // First try to switch to the network
        try {
            await provider.request({
                method: 'wallet_switchEthereumChain',
                params: [{ chainId: networkConfig.chainId }]
            });
            return; // If successful, return
        } catch (switchError: any) {
            // If the network is not added to the wallet
            if (switchError.code === 4902) {
                // Try to add the network
                try {
                    await provider.request({
                        method: 'wallet_addEthereumChain',
                        params: [networkConfig]
                    });
                    return; // If successful, return
                } catch (addError: any) {
                    console.error(`Failed to add ${env} network:`, addError);
                    throw new Error(`Failed to add ${env} network. Please add it manually in your wallet.`);
                }
            }
            
            // If user rejected the request
            if (switchError.code === 4001) {
                throw new Error('User rejected the network switch request.');
            }
            
            // For other errors, try alternative method
            console.log('Trying alternative network switch method...');
            
            // Alternative method 1: Using window.ethereum
            if (window.ethereum) {
                try {
                    await window.ethereum.request({
                        method: 'wallet_switchEthereumChain',
                        params: [{ chainId: networkConfig.chainId }]
                    });
                    return;
                } catch (e) {
                    console.log('Alternative method 1 failed:', e);
                }
            }
            
            // Alternative method 2: Using direct RPC call
            try {
                const web3 = new Web3(provider as any);
                await web3.eth.requestAccounts();
                await web3.eth.net.getId();
                return;
            } catch (e) {
                console.log('Alternative method 2 failed:', e);
            }
            
            // If all methods fail, throw the original error
            throw switchError;
        }
    } catch (error: any) {
        console.error('Network switch failed:', error);
        
        // Provide more specific error messages
        if (error.code === 4001) {
            throw new Error('User rejected the network switch request.');
        } else if (error.code === 4902) {
            throw new Error(`Please add ${env} network to your wallet manually.`);
        } else if (error.code === -32002) {
            throw new Error('Network switch request already pending. Please check your wallet.');
        } else {
            throw new Error(`Failed to switch network: ${error.message || 'Unknown error'}`);
        }
    }
}

/**
 * Alternative network switch function using direct RPC calls
 * @param {WalletProvider} provider - Wallet provider instance
 * @param {EnvType} env - Environment type
 */
async function switchNetworkWithRPC(provider: WalletProvider, env: EnvType): Promise<void> {
    const networkConfig = NETWORKS[env];
    const web3 = new Web3(provider as any);
    
    try {
        // Get current chain ID
        const currentChainId = await web3.eth.getChainId();
        const targetChainId = parseInt(networkConfig.chainId, 16);
        
        // If already on the correct network, return
        if (currentChainId === targetChainId) {
            return;
        }
        
        // Try to switch network
        await provider.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: networkConfig.chainId }]
        });
        
        // Verify the switch was successful
        const newChainId = await web3.eth.getChainId();
        if (newChainId !== targetChainId) {
            throw new Error('Network switch verification failed');
        }
    } catch (error: any) {
        if (error.code === 4902) {
            // Network not added, try to add it
            await provider.request({
                method: 'wallet_addEthereumChain',
                params: [networkConfig]
            });
            
            // Verify the network was added
            const newChainId = await web3.eth.getChainId();
            if (newChainId !== parseInt(networkConfig.chainId, 16)) {
                throw new Error('Network addition verification failed');
            }
        } else {
            throw error;
        }
    }
}

/**
 * Switch to specified network using ethers.js
 * @param {WalletProvider} provider - Wallet provider instance
 * @param {EnvType} env - Environment type
 */
async function switchNetworkWithEthers(provider: WalletProvider, env: EnvType): Promise<void> {
    const networkConfig = NETWORKS[env];
    const ethersProvider = new BrowserProvider(provider);
    
    try {
        // Get current network
        const network = await ethersProvider.getNetwork();
        const targetChainId = parseInt(networkConfig.chainId, 16);
        
        // If already on the correct network, return
        if (network.chainId === BigInt(targetChainId)) {
            return;
        }
        
        // Try to switch network
        await provider.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: networkConfig.chainId }]
        });
        
        // Verify the switch was successful
        const newNetwork = await ethersProvider.getNetwork();
        if (newNetwork.chainId !== BigInt(targetChainId)) {
            throw new Error('Network switch verification failed');
        }
    } catch (error: any) {
        if (error.code === 4902) {
            // Network not added, try to add it
            await provider.request({
                method: 'wallet_addEthereumChain',
                params: [networkConfig]
            });
            
            // Verify the network was added
            const newNetwork = await ethersProvider.getNetwork();
            if (newNetwork.chainId !== BigInt(parseInt(networkConfig.chainId, 16))) {
                throw new Error('Network addition verification failed');
            }
        } else {
            throw error;
        }
    }
}

/**
 * Switch network using direct window.ethereum call
 * @param {WalletProvider} provider - Wallet provider instance
 * @param {EnvType} env - Environment type
 */
async function switchNetworkDirect(provider: WalletProvider, env: EnvType): Promise<void> {
    const networkConfig = NETWORKS[env];
    
    try {
        // Method 1: Using window.ethereum directly
        if (window.ethereum) {
            try {
                await window.ethereum.request({
                    method: 'wallet_switchEthereumChain',
                    params: [{ chainId: networkConfig.chainId }]
                });
                return;
            } catch (error: any) {
                if (error.code === 4902) {
                    await window.ethereum.request({
                        method: 'wallet_addEthereumChain',
                        params: [networkConfig]
                    });
                    return;
                }
                throw error;
            }
        }
    } catch (error) {
        console.error('Direct switch failed:', error);
        throw error;
    }
}

/**
 * Switch network using sendAsync method
 * @param {WalletProvider} provider - Wallet provider instance
 * @param {EnvType} env - Environment type
 */
async function switchNetworkSendAsync(provider: WalletProvider, env: EnvType): Promise<void> {
    const networkConfig = NETWORKS[env];
    
    return new Promise((resolve, reject) => {
        if (!window.ethereum?.sendAsync) {
            reject(new Error('sendAsync method not available'));
            return;
        }

        window.ethereum.sendAsync({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: networkConfig.chainId }],
            from: account || undefined
        }, (error: any, response: any) => {
            if (error) {
                if (error.code === 4902) {
                    // Try to add the network
                    window.ethereum.sendAsync({
                        method: 'wallet_addEthereumChain',
                        params: [networkConfig],
                        from: account || undefined
                    }, (addError: any, addResponse: any) => {
                        if (addError) {
                            reject(addError);
                        } else {
                            resolve(addResponse);
                        }
                    });
                } else {
                    reject(error);
                }
            } else {
                resolve(response);
            }
        });
    });
}

/**
 * Switch network using legacy send method
 * @param {WalletProvider} provider - Wallet provider instance
 * @param {EnvType} env - Environment type
 */
async function switchNetworkLegacy(provider: WalletProvider, env: EnvType): Promise<void> {
    const networkConfig = NETWORKS[env];
    
    if (!window.ethereum?.send) {
        throw new Error('Legacy send method not available');
    }

    try {
        await window.ethereum.send('wallet_switchEthereumChain', [{ chainId: networkConfig.chainId }]);
    } catch (error: any) {
        if (error.code === 4902) {
            await window.ethereum.send('wallet_addEthereumChain', [networkConfig]);
        } else {
            throw error;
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
 * @property {Web3 | null} web3 - Web3 instance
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
    web3: Web3 | null;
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
    const [web3, setWeb3] = useState<Web3 | null>(null);
    const {iframeRef, loaded} = useCreate({timeout: TIME_OUT, src});
    const pendingCalls = useRef<Record<string, any>>({});
    const requestCounter = useRef(0);
    const [loading, setLoading] = useState<boolean>(false);
    const [account, setAccount] = useState<string | null>(null);
    const [txHash, setTxHash] = useState<string | null>(null);
    const [isConfirming, setIsConfirming] = useState(false);
    const [isConfirmed, setIsConfirmed] = useState(false);
    const [currentNetwork, setCurrentNetwork] = useState<string>('');
    const [isCorrectNetwork, setIsCorrectNetwork] = useState(false);
    const accountChangeCallbacks = useRef<((account: string | null) => void)[]>([]);
    const networkChangeCallbacks = useRef<((network: string) => void)[]>([]);
    const disconnectCallbacks = useRef<(() => void)[]>([]);

    // Initialize web3 and check network
    useEffect(() => {
        const provider = getInjectedProvider();
        if (provider && !web3) {
            setWeb3(new Web3(provider as any));
            
            // Check current network
            provider.request({ method: 'eth_chainId' })
                .then((chainId: string) => {
                    const isMainnet = chainId === NETWORKS.mainnet.chainId;
                    const isTestnet = chainId === NETWORKS.testnet.chainId;
                    setCurrentNetwork(isMainnet ? 'mainnet' : isTestnet ? 'testnet' : 'unknown');
                    setIsCorrectNetwork(env === 'mainnet' ? isMainnet : isTestnet);
                })
                .catch(console.error);
        }
    }, [web3, env]);

    // Listen for account and chain changes
    useEffect(() => {
        const provider = getInjectedProvider();
        if (!provider) return;

        const handleAccountsChanged = (accounts: string[]) => {
            console.log('Accounts changed:', accounts);
            const newAccount = accounts[0] || null;
            setAccount(newAccount);
            
            // Notify all account change callbacks
            accountChangeCallbacks.current.forEach(callback => {
                try {
                    callback(newAccount);
                } catch (error) {
                    console.error('Error in account change callback:', error);
                }
            });

            const currentProvider = getInjectedProvider();
            if (currentProvider) setWeb3(new Web3(currentProvider));
        };

        const handleChainChanged = (chainId: string) => {
            console.log('Chain changed:', chainId);
            const isMainnet = chainId === NETWORKS.mainnet.chainId;
            const isTestnet = chainId === NETWORKS.testnet.chainId;
            const newNetwork = isMainnet ? 'mainnet' : isTestnet ? 'testnet' : 'unknown';
            
            setCurrentNetwork(newNetwork);
            setIsCorrectNetwork(env === 'mainnet' ? isMainnet : isTestnet);
            
            // Notify all network change callbacks
            networkChangeCallbacks.current.forEach(callback => {
                try {
                    callback(newNetwork);
                } catch (error) {
                    console.error('Error in network change callback:', error);
                }
            });
            
            const currentProvider = getInjectedProvider();
            if (currentProvider) setWeb3(new Web3(currentProvider));
        };

        const handleDisconnect = (error: any) => {
            console.log('Disconnected:', error);
            setAccount(null);
            setWeb3(null);
            setCurrentNetwork('');
            setIsCorrectNetwork(false);
            
            // Notify all disconnect callbacks
            disconnectCallbacks.current.forEach(callback => {
                try {
                    callback();
                } catch (error) {
                    console.error('Error in disconnect callback:', error);
                }
            });
        };

        // Get initial account and chain
        if (!account) {
            Promise.all([
                provider.request({method: 'eth_accounts'}),
                provider.request({method: 'eth_chainId'})
            ]).then(([accounts, chainId]: [string[], string]) => {
                if (accounts?.length > 0) {
                    const newAccount = accounts[0];
                    setAccount(newAccount);
                    // Notify initial account
                    accountChangeCallbacks.current.forEach(callback => {
                        try {
                            callback(newAccount);
                        } catch (error) {
                            console.error('Error in initial account callback:', error);
                        }
                    });
                }
                
                const isMainnet = chainId === NETWORKS.mainnet.chainId;
                const isTestnet = chainId === NETWORKS.testnet.chainId;
                const newNetwork = isMainnet ? 'mainnet' : isTestnet ? 'testnet' : 'unknown';
                
                setCurrentNetwork(newNetwork);
                setIsCorrectNetwork(env === 'mainnet' ? isMainnet : isTestnet);
                
                // Notify initial network
                networkChangeCallbacks.current.forEach(callback => {
                    try {
                        callback(newNetwork);
                    } catch (error) {
                        console.error('Error in initial network callback:', error);
                    }
                });
            }).catch(console.error);
        }

        provider.on('accountsChanged', handleAccountsChanged);
        provider.on('chainChanged', handleChainChanged);
        provider.on('disconnect', handleDisconnect);

        return () => {
            provider.removeListener('accountsChanged', handleAccountsChanged);
            provider.removeListener('chainChanged', handleChainChanged);
            provider.removeListener('disconnect', handleDisconnect);
        };
    }, [web3, account, env]);

    // Add automatic network check and switch functionality
    useEffect(() => {
        const checkAndSwitchNetwork = async () => {
            const provider = getInjectedProvider();
            if (!provider) return;

            try {
                // Check current network
                const chainId = await provider.request({ method: 'eth_chainId' });
                const isMainnet = chainId === NETWORKS.mainnet.chainId;
                const isTestnet = chainId === NETWORKS.testnet.chainId;
                const currentNetwork = isMainnet ? 'mainnet' : isTestnet ? 'testnet' : 'unknown';
                
                // If network doesn't match, try all switching methods
                if (currentNetwork !== env) {
                    console.log(`Switching from ${currentNetwork} to ${env} network`);
                    
                    // Try all available methods in sequence
                    const methods = [
                        switchNetworkDirect,
                        switchNetworkSendAsync,
                        switchNetworkLegacy,
                        switchNetworkWithEthers,
                        switchToNetwork,
                        switchNetworkWithRPC
                    ];

                    let lastError: Error | null = null;
                    
                    for (const method of methods) {
                        try {
                            await method(provider, env);
                            console.log(`Successfully switched network using ${method.name}`);
                            return;
                        } catch (error: any) {
                            console.log(`Method ${method.name} failed:`, error);
                            lastError = error;
                        }
                    }

                    // If all methods failed, throw the last error
                    if (lastError) {
                        throw lastError;
                    }
                }
            } catch (error) {
                console.error('Error checking/switching network:', error);
            }
        };

        // If wallet is connected, check and switch network
        if (account) {
            checkAndSwitchNetwork();
        }
    }, [account, env]);

    /**
     * Connect wallet
     * Includes switching chain and requesting account
     */
    const connect = useCallback(async (): Promise<string> => {
        const provider = getInjectedProvider();
        if (!provider) {
            throw new Error('Please install a wallet extension like MetaMask, OKX, Bitget, TokenPocket, etc.');
        }

        try {
            // Request accounts first
            const accounts = await provider.request({method: 'eth_requestAccounts'});
            
            if (!accounts?.length) {
                throw new Error('No account found in your wallet. Please create or import an account.');
            }

            // Set account
            setAccount(accounts[0]);
            if (!web3 || web3.currentProvider !== provider) {
                setWeb3(new Web3(provider));
            }

            // Check and switch network
            const chainId = await provider.request({ method: 'eth_chainId' });
            const isMainnet = chainId === NETWORKS.mainnet.chainId;
            const isTestnet = chainId === NETWORKS.testnet.chainId;
            const currentNetwork = isMainnet ? 'mainnet' : isTestnet ? 'testnet' : 'unknown';
            
            if (currentNetwork !== env) {
                console.log(`Switching from ${currentNetwork} to ${env} network`);
                await switchToNetwork(provider, env);
            }

            return accounts[0];
        } catch (err: any) {
            console.error('Wallet connection error:', err);
            if (err.code === 4001) {
                throw new Error('User rejected wallet connection or wallet has no account. Please unlock your wallet and ensure you have at least one account.');
            }
            throw err;
        }
    }, [web3, env]);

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
        web3,
        txHash,
        isConfirmed,
        connect,
        isConnected: !!account,
        currentNetwork,
        isCorrectNetwork,
        onAccountChange,
        onNetworkChange,
        onDisconnect
    };
}