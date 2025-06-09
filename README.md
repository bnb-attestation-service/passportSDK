# BAS SDK

BAS SDK is a toolkit designed for blockchain interaction, providing a set of React hooks and utilities for seamless integration with blockchain networks.

## Features

- Wallet connection and management
- Smart contract interaction
- Error handling and parsing
- TypeScript support
- React hooks for easy integration

## Installation

```bash
npm install bas-sdk
# or
yarn add bas-sdk
```

## Usage

### Basic Usage

```tsx
import { usePassportAttention } from 'bas-sdk';

function YourComponent() {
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
            {!isConnected ? (
                <button onClick={connect}>Connect Wallet</button>
            ) : (
                <button onClick={() => handleMint('basic')}>
                    Mint Passport
                </button>
            )}
        </div>
    );
}
```

### Error Handling

The SDK provides comprehensive error handling for both transaction and contract errors:

```tsx
try {
    await handleMint('basic');
} catch (error) {
    console.error('Minting failed:', error.message);
}
```

## API Documentation

### Hooks

#### usePassportAttention

A hook for handling passport minting operations.

```tsx
const {
    handleMint,    // Function to handle minting
    isLoading,     // Loading state
    account,       // Connected account address
    connect,       // Function to connect wallet
    isConnected    // Connection state
} = usePassportAttention({
    address: string;    // Contract address
    inviteCode: number; // Invite code
    env?: 'mainnet' | 'testnet'; // Environment
});
```

## Development

### Prerequisites

- Node.js >= 14
- Yarn or npm

### Setup

1. Clone the repository:
```bash
git clone https://github.com/your-username/bas-sdk.git
cd bas-sdk
```

2. Install dependencies:
```bash
yarn install
```

3. Start development:
```bash
yarn dev
```

### Scripts

- `yarn build` - Build the package
- `yarn test` - Run tests
- `yarn lint` - Run linter
- `yarn format` - Format code

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

