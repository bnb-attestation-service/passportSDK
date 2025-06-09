import React from 'react';
import { usePassportAttention } from '../src';

const BasicExample: React.FC = () => {
    const {
        handleMint,
        isLoading,
        account,
        connect,
        isConnected
    } = usePassportAttention({
        address: '0x...', // Your contract address
        inviteCode: 123,
        env: 'testnet'
    });

    return (
        <div>
            <h1>BAS SDK Basic Example</h1>
            
            {!isConnected ? (
                <button onClick={connect}>
                    Connect Wallet
                </button>
            ) : (
                <div>
                    <p>Connected Account: {account}</p>
                    <button 
                        onClick={() => handleMint('basic')}
                        disabled={isLoading}
                    >
                        {isLoading ? 'Processing...' : 'Mint Passport'}
                    </button>
                </div>
            )}
        </div>
    );
};

export default BasicExample; 