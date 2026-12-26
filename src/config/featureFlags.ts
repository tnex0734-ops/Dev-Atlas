// Honest, fail-closed feature flags and integration readiness status for DevAtlas Expansion modules.
// Missing external secrets/OAuth/backend deployment stay explicitly disabled or labelled demo-only.

export interface FeatureFlagsConfig {
  designReview: {
    enabled: boolean;
    figmaOAuthConfigured: boolean;
    figmaApiConfigured: boolean;
    demoMode: boolean;
    statusLabel: string;
  };
  feedbackConnectors: {
    enabled: boolean;
    csvImportEnabled: boolean;
    appStoreConnectConfigured: boolean;
    googlePlayConfigured: boolean;
    redditContractApproved: boolean;
    demoMode: boolean;
  };
  competitorMonitoring: {
    enabled: boolean;
    scheduledFetchEnabled: boolean;
    demoMode: boolean;
  };
  hrDemo: {
    enabled: boolean;
    syntheticOnlyLabel: string;
  };
  hrLiveData: {
    enabled: boolean;
    reason: string;
  };
  candidateVault: {
    enabled: boolean;
    productionStorageEnabled: boolean;
    reason: string;
  };
  emailSending: {
    enabled: boolean;
    gmailConfigured: boolean;
    microsoftGraphConfigured: boolean;
    demoOutboxOnly: boolean;
    reason: string;
  };
  meetingDocumentSync: {
    flagEnabled: boolean;
    backendVerified: boolean;
    reason: string;
  };
}

export const EXPANSION_FEATURE_FLAGS: FeatureFlagsConfig = {
  designReview: {
    enabled: true,
    figmaOAuthConfigured: false,
    figmaApiConfigured: false,
    demoMode: true,
    statusLabel: 'Official Figma Embed active • Server-side Figma OAuth not configured',
  },
  feedbackConnectors: {
    enabled: true,
    csvImportEnabled: true,
    appStoreConnectConfigured: false,
    googlePlayConfigured: false,
    redditContractApproved: false,
    demoMode: true,
  },
  competitorMonitoring: {
    enabled: true,
    scheduledFetchEnabled: false,
    demoMode: true,
  },
  hrDemo: {
    enabled: true,
    syntheticOnlyLabel: 'Demo mode — synthetic candidates and documents only',
  },
  hrLiveData: {
    enabled: false,
    reason:
      'Disabled until staging Firebase Auth claims, private HR Firestore rules, and Cloud Functions are deployed and verified.',
  },
  candidateVault: {
    enabled: true,
    productionStorageEnabled: false,
    reason:
      'Firebase Storage bucket / signed-URL handler not provisioned in this environment. Real PII upload disabled; synthetic local demo mode active.',
  },
  emailSending: {
    enabled: true,
    gmailConfigured: false,
    microsoftGraphConfigured: false,
    demoOutboxOnly: true,
    reason:
      'Gmail API / Microsoft Graph OAuth not configured on backend. Simulated Demo Outbox active — zero external emails are transmitted.',
  },
  meetingDocumentSync: {
    flagEnabled:
      typeof import.meta !== 'undefined' &&
      import.meta.env?.VITE_ENABLE_MEETING_DOCUMENT_SYNC === 'true',
    backendVerified: false,
    reason:
      'Separate backend readiness probe (/api/docs/google/status) verifies Google Docs & Drive credentials before enabling live external writes.',
  },
};
