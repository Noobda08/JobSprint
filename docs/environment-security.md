# Environment configuration

Signing keys, database credentials and OAuth secrets belong in the deployment host's secret settings. The example environment file contains names only.

The institution and administrator modules remain disabled in the B2C profile. Before enabling either module, provision fresh signing keys through a secured operator workflow and test the configuration in isolation.

The creator bootstrap helper belongs under scripts/, outside the web root. Run it only as an authorised operator against a disposable test environment until its workflow has been reviewed.

This change removes a committed signing-key value and illustrative privileged-account details from the branch's current files. It does not revoke previously committed values, clean historical refs, certify authentication, or rotate any live credential. Any rotation, deployment change or historical remediation requires a separate approved action.

The manifest and lockfile still require reconciliation before clean installation can be claimed.
