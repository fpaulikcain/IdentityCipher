import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface DIDData {
  id: number;
  name: string;
  did: string;
  tagCount: number;
  privacyScore: number;
  timestamp: number;
  creator: string;
  publicValue1: number;
  publicValue2: number;
  isVerified?: boolean;
  decryptedValue?: number;
  encryptedValueHandle?: string;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [dids, setDids] = useState<DIDData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingDID, setCreatingDID] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newDIDData, setNewDIDData] = useState({ name: "", tagCount: "", score: "" });
  const [selectedDID, setSelectedDID] = useState<DIDData | null>(null);
  const [decryptedData, setDecryptedData] = useState<{ tagCount: number | null; privacyScore: number | null }>({ tagCount: null, privacyScore: null });
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [history, setHistory] = useState<{action: string, time: number, data?: any}[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [showStats, setShowStats] = useState(false);

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) {
        return;
      }
      
      if (isInitialized) {
        return;
      }
      
      if (fhevmInitializing) {
        return;
      }
      
      try {
        setFhevmInitializing(true);
        await initialize();
        addHistory("FHEVM initialized", "system");
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  const addHistory = (action: string, data?: any) => {
    setHistory(prev => [{
      action,
      time: Date.now(),
      data
    }, ...prev.slice(0, 9)]);
  };

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        console.warn('No contract available');
        setDids([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const didsList: DIDData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          didsList.push({
            id: parseInt(businessId.replace('did-', '')) || Date.now(),
            name: businessData.name,
            did: businessId,
            tagCount: Number(businessData.publicValue1) || 0,
            privacyScore: Number(businessData.publicValue2) || 0,
            timestamp: Number(businessData.timestamp),
            creator: businessData.creator,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setDids(didsList);
      addHistory("Data loaded", { count: didsList.length });
    } catch (e) {
      console.error('Failed to load data from blockchain:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setDids([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please connect your wallet" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initialization" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createDID = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingDID(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating with FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Contract error");
      
      const tagValue = parseInt(newDIDData.tagCount) || 0;
      const businessId = `did-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, tagValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newDIDData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newDIDData.tagCount) || 0,
        parseInt(newDIDData.score) || 0,
        "DID Aggregator Data"
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Confirming..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      addHistory("Created DID", { name: newDIDData.name });
      await loadData();
      setShowCreateModal(false);
      setNewDIDData({ name: "", tagCount: "", score: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected") 
        ? "Transaction rejected" 
        : "Failed: " + (e.message || "Error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingDID(false); 
    }
  };

  const handleDecryptClick = async (businessId: string) => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not ready" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(businessId);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      addHistory("Decrypted data", { id: businessId, value: clearValue });
      await loadData();
      
      setTransactionStatus({ visible: true, status: "success", message: "Decrypted!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed: " + (e.message || "Error") 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const callIsAvailable = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) throw new Error("No contract");
      
      const result = await contract.isAvailable();
      
      setTransactionStatus({ 
        visible: true, 
        status: "success", 
        message: "isAvailable: " + result 
      });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      addHistory("Called isAvailable", { result });
    } catch (e) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Call failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const filteredDids = dids.filter(did => 
    did.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    did.did.toLowerCase().includes(searchTerm.toLowerCase()) ||
    did.creator.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading Cipher DID Aggregator...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>Cipher DID Aggregator</h1>
        </div>
        
        <div className="header-actions">
          <button 
            onClick={callIsAvailable} 
            className="action-btn neon"
            title="Check contract availability"
          >
            Check Contract
          </button>
          <button 
            onClick={() => setShowStats(!showStats)} 
            className="action-btn neon"
          >
            {showStats ? "Hide Stats" : "Show Stats"}
          </button>
          <button 
            onClick={handleCreateClick} 
            className={`action-btn neon ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet" : !isInitialized ? "Initializing..." : ""}
          >
            + New DID
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      {!isConnected && (
        <div className="connection-banner">
          <div className="banner-content">
            <span className="banner-icon">🔐</span>
            <div className="banner-text">
              <strong>Connect Your Wallet</strong> to use FHE SDK
            </div>
            <button 
              className="banner-close" 
              onClick={() => setShowConnectPrompt(false)}
            >
              ×
            </button>
          </div>
        </div>
      )}
      
      {showConnectPrompt && (
        <div className="modal-overlay">
          <div className="connect-prompt-modal">
            <div className="modal-header">
              <h2>Connect Wallet</h2>
              <button onClick={() => setShowConnectPrompt(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="connect-icon">🔐</div>
              <h3>Wallet Required</h3>
              <p>To use Cipher DID Aggregator, you need to:</p>
              
              <div className="connect-steps">
                <div className="step">
                  <div className="step-number">1</div>
                  <div className="step-content">
                    <h4>Connect Wallet</h4>
                    <p>Use the button in the top right</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">2</div>
                  <div className="step-content">
                    <h4>Initialize FHE</h4>
                    <p>FHEVM will initialize</p>
                  </div>
                </div>
              </div>
              
              <div className="wallet-connect-center">
                <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowConnectPrompt(false)} className="cancel-btn">Cancel</button>
            </div>
          </div>
        </div>
      )}
      
      <div className="main-content">
        <div className="side-panel">
          <div className="search-section">
            <input 
              type="text" 
              placeholder="Search DIDs..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="search-input"
            />
          </div>
          
          <div className="stats-section">
            <h3>Network Stats</h3>
            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-label">Total DIDs</div>
                <div className="stat-value">{dids.length}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Verified</div>
                <div className="stat-value">{dids.filter(d => d.isVerified).length}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Avg Tags</div>
                <div className="stat-value">
                  {dids.length > 0 ? Math.round(dids.reduce((sum, d) => sum + d.tagCount, 0) / dids.length) : 0}
                </div>
              </div>
            </div>
          </div>
          
          <div className="history-section">
            <div className="history-header">
              <h3>Recent Activity</h3>
              <button onClick={() => setShowHistory(!showHistory)} className="history-toggle">
                {showHistory ? "Hide" : "Show"}
              </button>
            </div>
            {showHistory && (
              <div className="history-list">
                {history.length === 0 ? (
                  <div className="history-empty">No activity</div>
                ) : (
                  history.map((item, idx) => (
                    <div key={idx} className="history-item">
                      <div className="history-time">
                        {new Date(item.time).toLocaleTimeString()}
                      </div>
                      <div className="history-action">{item.action}</div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
        
        <div className="content-area">
          {showStats && (
            <div className="stats-display">
              <div className="stat-box">
                <h3>DID Distribution</h3>
                <div className="chart-placeholder">
                  <div className="chart-bar" style={{ height: '60%' }}></div>
                  <div className="chart-bar" style={{ height: '40%' }}></div>
                  <div className="chart-bar" style={{ height: '80%' }}></div>
                  <div className="chart-bar" style={{ height: '30%' }}></div>
                </div>
              </div>
              <div className="stat-box">
                <h3>Encryption Status</h3>
                <div className="status-grid">
                  <div className="status-item encrypted">Encrypted: {dids.length}</div>
                  <div className="status-item verified">Verified: {dids.filter(d => d.isVerified).length}</div>
                  <div className="status-item pending">Pending: {dids.filter(d => !d.isVerified).length}</div>
                </div>
              </div>
            </div>
          )}
          
          <div className="dids-section">
            <div className="section-header">
              <h2>DID Registry</h2>
              <div className="header-actions">
                <button 
                  onClick={loadData} 
                  className="action-btn neon" 
                  disabled={isRefreshing}
                >
                  {isRefreshing ? "Refreshing..." : "Refresh"}
                </button>
              </div>
            </div>
            
            {!isConnected && (
              <div className="view-only-notice">
                <div className="notice-icon">👀</div>
                <div className="notice-content">
                  <h4>View Only Mode</h4>
                  <p>Connect wallet to enable FHE operations</p>
                </div>
              </div>
            )}
            
            <div className="dids-grid">
              {filteredDids.length === 0 ? (
                <div className="no-dids">
                  <p>No DIDs found</p>
                  <button 
                    className={`action-btn neon ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                    onClick={handleCreateClick}
                  >
                    {!isConnected ? "Connect to Create" : "Create First DID"}
                  </button>
                </div>
              ) : filteredDids.map((did, index) => (
                <div 
                  className={`did-card ${did.isVerified ? "verified" : ""}`} 
                  key={index}
                  onClick={() => setSelectedDID(did)}
                >
                  <div className="did-header">
                    <div className="did-name">{did.name}</div>
                    <div className={`did-status ${did.isVerified ? "verified" : "encrypted"}`}>
                      {did.isVerified ? "✅ Verified" : "🔐 Encrypted"}
                    </div>
                  </div>
                  <div className="did-id">{did.did}</div>
                  <div className="did-stats">
                    <div className="stat">
                      <span>Tags:</span>
                      <strong>{did.tagCount}</strong>
                    </div>
                    <div className="stat">
                      <span>Privacy:</span>
                      <strong>{did.privacyScore}</strong>
                    </div>
                  </div>
                  <div className="did-creator">
                    Creator: {did.creator.substring(0, 6)}...{did.creator.substring(38)}
                  </div>
                  <button 
                    className={`decrypt-btn ${did.isVerified ? 'verified' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDecryptClick(did.did);
                    }}
                  >
                    {did.isVerified ? "Verified" : "Decrypt"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      
      {showCreateModal && (
        <ModalCreateDID 
          onSubmit={createDID} 
          onClose={() => setShowCreateModal(false)} 
          creating={creatingDID} 
          didData={newDIDData} 
          setDIDData={setNewDIDData}
          isEncrypting={isEncrypting}
        />
      )}
      
      {selectedDID && (
        <DIDDetailModal 
          did={selectedDID} 
          onClose={() => { 
            setSelectedDID(null); 
            setDecryptedData({ tagCount: null, privacyScore: null }); 
          }} 
          decryptedData={decryptedData} 
          setDecryptedData={setDecryptedData} 
          isDecrypting={isDecrypting || fheIsDecrypting} 
          decryptData={() => handleDecryptClick(selectedDID.did)}
          isConnected={isConnected}
          isFhevmInitialized={isInitialized && !fhevmInitializing}
        />
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

const ModalCreateDID: React.FC<{
  onSubmit: () => void; 
  onClose: () => void; 
  creating: boolean;
  didData: any;
  setDIDData: (data: any) => void;
  isEncrypting: boolean;
}> = ({ onSubmit, onClose, creating, didData, setDIDData, isEncrypting }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    if (name === 'tagCount') {
      const intValue = value.replace(/[^\d]/g, '');
      setDIDData({ ...didData, [name]: intValue });
    } else {
      setDIDData({ ...didData, [name]: value });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="create-did-modal">
        <div className="modal-header">
          <h2>New DID</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="fhe-notice">
            <strong>FHE 🔐 Encryption</strong>
            <p>Tag count encrypted with FHE (Integer only)</p>
          </div>
          
          <div className="form-group">
            <label>DID Name *</label>
            <input 
              type="text" 
              name="name" 
              value={didData.name} 
              onChange={handleChange} 
              placeholder="Enter name..." 
            />
          </div>
          
          <div className="form-group">
            <label>Tag Count (Integer) *</label>
            <input 
              type="number" 
              name="tagCount" 
              value={didData.tagCount} 
              onChange={handleChange} 
              placeholder="Enter count..." 
              step="1"
              min="0"
            />
            <div className="data-type-label">FHE Encrypted Integer</div>
          </div>
          
          <div className="form-group">
            <label>Privacy Score (1-100) *</label>
            <input 
              type="number" 
              min="1" 
              max="100" 
              name="score" 
              value={didData.score} 
              onChange={handleChange} 
              placeholder="Enter score..." 
            />
            <div className="data-type-label">Public Data</div>
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn">Cancel</button>
          <button 
            onClick={onSubmit} 
            disabled={creating || isEncrypting || !didData.name || !didData.tagCount || !didData.score} 
            className="submit-btn"
          >
            {creating || isEncrypting ? "Encrypting..." : "Create"}
          </button>
        </div>
      </div>
    </div>
  );
};

const DIDDetailModal: React.FC<{
  did: DIDData;
  onClose: () => void;
  decryptedData: { tagCount: number | null; privacyScore: number | null };
  setDecryptedData: (value: { tagCount: number | null; privacyScore: number | null }) => void;
  isDecrypting: boolean;
  decryptData: () => Promise<number | null>;
  isConnected: boolean;
  isFhevmInitialized: boolean;
}> = ({ did, onClose, decryptedData, setDecryptedData, isDecrypting, decryptData, isConnected, isFhevmInitialized }) => {
  const handleDecrypt = async () => {
    if (!isConnected) {
      return;
    }
    
    if (!isFhevmInitialized) {
      return;
    }
    
    if (decryptedData.tagCount !== null) { 
      setDecryptedData({ tagCount: null, privacyScore: null }); 
      return; 
    }
    
    const decrypted = await decryptData();
    if (decrypted !== null) {
      setDecryptedData({ tagCount: decrypted, privacyScore: decrypted });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="did-detail-modal">
        <div className="modal-header">
          <h2>DID Details</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="did-info">
            <div className="info-item">
              <span>Name:</span>
              <strong>{did.name}</strong>
            </div>
            <div className="info-item">
              <span>DID:</span>
              <strong>{did.did}</strong>
            </div>
            <div className="info-item">
              <span>Created:</span>
              <strong>{new Date(did.timestamp * 1000).toLocaleDateString()}</strong>
            </div>
            <div className="info-item">
              <span>Privacy Score:</span>
              <strong>{did.publicValue2}/100</strong>
            </div>
          </div>
          
          <div className="data-section">
            <h3>Encrypted Data</h3>
            
            <div className="data-row">
              <div className="data-label">Tag Count:</div>
              <div className="data-value">
                {did.isVerified && did.decryptedValue ? 
                  `${did.decryptedValue} (Verified)` : 
                  decryptedData.tagCount !== null ? 
                  `${decryptedData.tagCount} (Decrypted)` : 
                  "🔐 Encrypted Integer"
                }
              </div>
              {!isConnected ? (
                <button 
                  className="decrypt-btn disabled"
                  title="Connect wallet to decrypt"
                >
                  🔐 Connect
                </button>
              ) : !isFhevmInitialized ? (
                <button 
                  className="decrypt-btn disabled"
                  title="FHEVM initializing..."
                >
                  ⏳ Wait
                </button>
              ) : (
                <button 
                  className={`decrypt-btn ${(did.isVerified || decryptedData.tagCount !== null) ? 'decrypted' : ''}`}
                  onClick={handleDecrypt} 
                  disabled={isDecrypting}
                >
                  {isDecrypting ? (
                    "🔓 Verifying..."
                  ) : did.isVerified ? (
                    "✅ Verified"
                  ) : decryptedData.tagCount !== null ? (
                    "🔄 Re-verify"
                  ) : (
                    "🔓 Verify"
                  )}
                </button>
              )}
            </div>
            
            <div className="fhe-info">
              <div className="fhe-icon">🔐</div>
              <div>
                <strong>FHE 🔐 Decryption</strong>
                <p>Data encrypted on-chain. Verify performs offline decryption and on-chain verification.</p>
                {!isConnected && (
                  <p className="fhe-warning">⚠️ Connect wallet to decrypt</p>
                )}
              </div>
            </div>
          </div>
          
          {(did.isVerified || decryptedData.tagCount !== null) && (
            <div className="analysis-section">
              <h3>Analysis</h3>
              
              <div className="analysis-grid">
                <div className="analysis-item">
                  <div className="analysis-label">Tag Density</div>
                  <div className="analysis-value">
                    {Math.round((did.isVerified ? (did.decryptedValue || 0) : (decryptedData.tagCount || 0)) * 1.5)}
                  </div>
                </div>
                <div className="analysis-item">
                  <div className="analysis-label">Network Weight</div>
                  <div className="analysis-value">
                    {Math.round((did.isVerified ? (did.decryptedValue || 0) : (decryptedData.tagCount || 0)) * 0.8)}
                  </div>
                </div>
                <div className="analysis-item">
                  <div className="analysis-label">Identity Score</div>
                  <div className="analysis-value">
                    {Math.round((did.isVerified ? (did.decryptedValue || 0) : (decryptedData.tagCount || 0)) + did.publicValue2)}
                  </div>
                </div>
              </div>
              
              <div className="decrypted-values">
                <div className="value-item">
                  <span>Tag Count:</span>
                  <strong>
                    {did.isVerified ? 
                      `${did.decryptedValue} (Verified)` : 
                      `${decryptedData.tagCount} (Local)`
                    }
                  </strong>
                  <span className={`data-badge ${did.isVerified ? 'verified' : 'local'}`}>
                    {did.isVerified ? 'Verified' : 'Local'}
                  </span>
                </div>
                <div className="value-item">
                  <span>Privacy Score:</span>
                  <strong>{did.publicValue2}/100</strong>
                  <span className="data-badge public">Public</span>
                </div>
              </div>
            </div>
          )}
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="close-btn">Close</button>
          {!did.isVerified && isConnected && isFhevmInitialized && (
            <button 
              onClick={handleDecrypt} 
              disabled={isDecrypting}
              className="verify-btn"
            >
              {isDecrypting ? "Verifying..." : "Verify on-chain"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;