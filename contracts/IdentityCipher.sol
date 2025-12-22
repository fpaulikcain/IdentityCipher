pragma solidity ^08.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract IdentityCipher is ZamaEthereumConfig {
    
    struct DIDData {
        string identifier;              
        euint32 encryptedValue;        
        uint256 publicValue1;          
        uint256 publicValue2;          
        string description;            
        address creator;               
        uint256 timestamp;             
        uint32 decryptedValue; 
        bool isVerified; 
    }
    

    mapping(string => DIDData) public didData;
    
    string[] public didIds;
    
    event DIDDataCreated(string indexed didId, address indexed creator);
    event DecryptionVerified(string indexed didId, uint32 decryptedValue);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createDIDData(
        string calldata didId,
        string calldata identifier,
        externalEuint32 encryptedValue,
        bytes calldata inputProof,
        uint256 publicValue1,
        uint256 publicValue2,
        string calldata description
    ) external {
        require(bytes(didData[didId].identifier).length == 0, "DID data already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedValue, inputProof)), "Invalid encrypted input");
        
        didData[didId] = DIDData({
            identifier: identifier,
            encryptedValue: FHE.fromExternal(encryptedValue, inputProof),
            publicValue1: publicValue1,
            publicValue2: publicValue2,
            description: description,
            creator: msg.sender,
            timestamp: block.timestamp,
            decryptedValue: 0,
            isVerified: false
        });
        
        FHE.allowThis(didData[didId].encryptedValue);
        
        FHE.makePubliclyDecryptable(didData[didId].encryptedValue);
        
        didIds.push(didId);
        
        emit DIDDataCreated(didId, msg.sender);
    }
    
    function verifyDecryption(
        string calldata didId, 
        bytes memory abiEncodedClearValue,
        bytes memory decryptionProof
    ) external {
        require(bytes(didData[didId].identifier).length > 0, "DID data does not exist");
        require(!didData[didId].isVerified, "Data already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(didData[didId].encryptedValue);
        
        FHE.checkSignatures(cts, abiEncodedClearValue, decryptionProof);
        
        uint32 decodedValue = abi.decode(abiEncodedClearValue, (uint32));
        
        didData[didId].decryptedValue = decodedValue;
        didData[didId].isVerified = true;
        
        emit DecryptionVerified(didId, decodedValue);
    }
    
    function getEncryptedValue(string calldata didId) external view returns (euint32) {
        require(bytes(didData[didId].identifier).length > 0, "DID data does not exist");
        return didData[didId].encryptedValue;
    }
    
    function getDIDData(string calldata didId) external view returns (
        string memory identifier,
        uint256 publicValue1,
        uint256 publicValue2,
        string memory description,
        address creator,
        uint256 timestamp,
        bool isVerified,
        uint32 decryptedValue
    ) {
        require(bytes(didData[didId].identifier).length > 0, "DID data does not exist");
        DIDData storage data = didData[didId];
        
        return (
            data.identifier,
            data.publicValue1,
            data.publicValue2,
            data.description,
            data.creator,
            data.timestamp,
            data.isVerified,
            data.decryptedValue
        );
    }
    
    function getAllDIDIds() external view returns (string[] memory) {
        return didIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}