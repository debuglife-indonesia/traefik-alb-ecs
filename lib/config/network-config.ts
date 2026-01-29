/**
 * Network configuration interface for existing VPC
 * Subnet information is automatically discovered via Vpc.fromLookup
 */
export interface NetworkConfig {
  /** Existing VPC ID */
  vpcId: string;
  /** AWS region */
  region: string;
}

/**
 * Network configuration values
 */
export const networkConfig: NetworkConfig = {
  vpcId: 'vpc-0d58f305f3d7804eb',
  region: 'ap-southeast-1',
};
