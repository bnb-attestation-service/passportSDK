import { useCallback, useEffect, useState } from 'react';
import { ethers } from 'ethers';
import { useWeb3React } from '@web3-react/core';
import funcABI from '../abi/func_abi.json';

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
        rpcUrls: ['https://data-seed-prebsc-1-s1.binance.org:8545/'],
        blockExplorerUrls: ['https://testnet.bscscan.com/']
    }
};

/**
 * Interface for attestation record
 */
interface AttestationRecord {
    attestation_id: string;
    proof_hash: string;
    timestamp: number;
    _type: number;
}

/**
 * Interface for the hook's props
 */
interface UseAttestationQueriesProps {
    contractAddress: string;
    env?: 'mainnet' | 'testnet';
    rpcUrls?: {
        mainnet?: string;
        testnet?: string;
    };
}

/**
 * Interface for the hook's return value
 */
interface UseAttestationQueriesReturn {
    // Query methods
    getUserAttestedSchemas: (user: string) => Promise<string[]>;
    getUserAttestedSchemasInGivenSchemaSet: (user: string, schemas: string[]) => Promise<string[]>;
    getUserLastAttestationRecord: (user: string, schemaId: string) => Promise<[AttestationRecord, boolean]>;
    userFinishedAllAttestation: (user: string, schemas: string[]) => Promise<boolean>;
    userFinishedAllAttestationsAfter: (user: string, schemas: string[], timestamp: number) => Promise<boolean>;
    userFinishedOneOfAttestation: (user: string, schemas: string[]) => Promise<boolean>;
    userFinishedOneOfAttestationAfter: (user: string, schemas: string[], timestamp: number) => Promise<boolean>;
    
    // Network methods
    switchNetwork: (network: 'mainnet' | 'testnet') => Promise<void>;
    currentNetwork: string;
    isCorrectNetwork: boolean;
    
    // State
    isLoading: boolean;
    error: Error | null;
}

/**
 * Hook for interacting with attestation contract queries
 * @param props - The hook's configuration
 * @returns Object containing query methods and state
 */
export function useAttestationQueries({
    contractAddress,
    env = 'testnet',
    rpcUrls
}: UseAttestationQueriesProps): UseAttestationQueriesReturn {
    const { library, account, chainId, activate } = useWeb3React();
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<Error | null>(null);
    const [currentNetwork, setCurrentNetwork] = useState<string>('');
    const [isCorrectNetwork, setIsCorrectNetwork] = useState(false);

    // Update network configuration with custom RPC URLs if provided
    const networkConfig = {
        ...NETWORKS,
        mainnet: rpcUrls?.mainnet ? { ...NETWORKS.mainnet, rpcUrls: [rpcUrls.mainnet] } : NETWORKS.mainnet,
        testnet: rpcUrls?.testnet ? { ...NETWORKS.testnet, rpcUrls: [rpcUrls.testnet] } : NETWORKS.testnet
    };

    // Check and update network status
    useEffect(() => {
        if (chainId) {
            const isMainnet = chainId === NETWORKS.mainnet.chainId;
            const isTestnet = chainId === NETWORKS.testnet.chainId;
            setCurrentNetwork(isMainnet ? 'mainnet' : isTestnet ? 'testnet' : 'unknown');
            setIsCorrectNetwork(env === 'mainnet' ? isMainnet : isTestnet);
        }
    }, [chainId, env]);

    // Create contract instance
    const getContract = useCallback(() => {
        if (!library) throw new Error('Web3 provider not initialized');
        return new ethers.Contract(contractAddress, funcABI, library);
    }, [library, contractAddress]);

    /**
     * Switch to the specified network
     */
    const switchNetwork = useCallback(async (network: 'mainnet' | 'testnet') => {
        try {
            setIsLoading(true);
            setError(null);

            if (!library?.provider?.request) {
                throw new Error('Provider does not support network switching');
            }

            const targetNetwork = networkConfig[network];
            await library.provider.request({
                method: 'wallet_switchEthereumChain',
                params: [{ chainId: targetNetwork.chainId }]
            });
        } catch (err: any) {
            // If the network is not added to the wallet, add it
            if (err.code === 4902) {
                try {
                    await library.provider.request({
                        method: 'wallet_addEthereumChain',
                        params: [networkConfig[network]]
                    });
                } catch (addError) {
                    setError(addError instanceof Error ? addError : new Error('Failed to add network'));
                    throw addError;
                }
            } else {
                setError(err instanceof Error ? err : new Error('Failed to switch network'));
                throw err;
            }
        } finally {
            setIsLoading(false);
        }
    }, [library, networkConfig]);

    // Switch to the correct network when env changes
    useEffect(() => {
        if (library && !isCorrectNetwork) {
            switchNetwork(env).catch(console.error);
        }
    }, [env, library, isCorrectNetwork, switchNetwork]);

    /**
     * Get all attested schemas for a user
     */
    const getUserAttestedSchemas = useCallback(async (user: string): Promise<string[]> => {
        try {
            setIsLoading(true);
            setError(null);
            const contract = getContract();
            const schemas = await contract.get_user_attested_schemas(user);
            return schemas;
        } catch (err) {
            setError(err instanceof Error ? err : new Error('Failed to get attested schemas'));
            throw err;
        } finally {
            setIsLoading(false);
        }
    }, [getContract]);

    /**
     * Get attested schemas for a user within a given schema set
     */
    const getUserAttestedSchemasInGivenSchemaSet = useCallback(async (
        user: string,
        schemas: string[]
    ): Promise<string[]> => {
        try {
            setIsLoading(true);
            setError(null);
            const contract = getContract();
            const result = await contract.get_user_attested_schemas_in_given_schema_set(user, schemas);
            return result;
        } catch (err) {
            setError(err instanceof Error ? err : new Error('Failed to get attested schemas in set'));
            throw err;
        } finally {
            setIsLoading(false);
        }
    }, [getContract]);

    /**
     * Get the last attestation record for a user and schema
     */
    const getUserLastAttestationRecord = useCallback(async (
        user: string,
        schemaId: string
    ): Promise<[AttestationRecord, boolean]> => {
        try {
            setIsLoading(true);
            setError(null);
            const contract = getContract();
            const [record, exists] = await contract.get_user_last_attestation_record(user, schemaId);
            return [record, exists];
        } catch (err) {
            setError(err instanceof Error ? err : new Error('Failed to get last attestation record'));
            throw err;
        } finally {
            setIsLoading(false);
        }
    }, [getContract]);

    /**
     * Check if user has completed all attestations
     */
    const userFinishedAllAttestation = useCallback(async (
        user: string,
        schemas: string[]
    ): Promise<boolean> => {
        try {
            setIsLoading(true);
            setError(null);
            const contract = getContract();
            const result = await contract.user_finished_all_attestation(user, schemas);
            return result;
        } catch (err) {
            setError(err instanceof Error ? err : new Error('Failed to check attestation completion'));
            throw err;
        } finally {
            setIsLoading(false);
        }
    }, [getContract]);

    /**
     * Check if user has completed all attestations after a specific timestamp
     */
    const userFinishedAllAttestationsAfter = useCallback(async (
        user: string,
        schemas: string[],
        timestamp: number
    ): Promise<boolean> => {
        try {
            setIsLoading(true);
            setError(null);
            const contract = getContract();
            const result = await contract.user_finished_all_attestations_after(user, schemas, timestamp);
            return result;
        } catch (err) {
            setError(err instanceof Error ? err : new Error('Failed to check attestation completion after timestamp'));
            throw err;
        } finally {
            setIsLoading(false);
        }
    }, [getContract]);

    /**
     * Check if user has completed at least one attestation
     */
    const userFinishedOneOfAttestation = useCallback(async (
        user: string,
        schemas: string[]
    ): Promise<boolean> => {
        try {
            setIsLoading(true);
            setError(null);
            const contract = getContract();
            const result = await contract.user_finished_one_of_attestation(user, schemas);
            return result;
        } catch (err) {
            setError(err instanceof Error ? err : new Error('Failed to check attestation completion'));
            throw err;
        } finally {
            setIsLoading(false);
        }
    }, [getContract]);

    /**
     * Check if user has completed at least one attestation after a specific timestamp
     */
    const userFinishedOneOfAttestationAfter = useCallback(async (
        user: string,
        schemas: string[],
        timestamp: number
    ): Promise<boolean> => {
        try {
            setIsLoading(true);
            setError(null);
            const contract = getContract();
            const result = await contract.user_finished_one_of_attestation_after(user, schemas, timestamp);
            return result;
        } catch (err) {
            setError(err instanceof Error ? err : new Error('Failed to check attestation completion after timestamp'));
            throw err;
        } finally {
            setIsLoading(false);
        }
    }, [getContract]);

    return {
        getUserAttestedSchemas,
        getUserAttestedSchemasInGivenSchemaSet,
        getUserLastAttestationRecord,
        userFinishedAllAttestation,
        userFinishedAllAttestationsAfter,
        userFinishedOneOfAttestation,
        userFinishedOneOfAttestationAfter,
        switchNetwork,
        currentNetwork,
        isCorrectNetwork,
        isLoading,
        error
    };
} 