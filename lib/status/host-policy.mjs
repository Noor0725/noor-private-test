import {READ_ONLY_MAINTENANCE} from '../noor/write-policy.mjs';

// The framework adapter still requires the server registry and DB binding.
// Maintenance builds close the adapter before reading either binding.
export const HOSTED_STATUS_ENABLED = !READ_ONLY_MAINTENANCE;
