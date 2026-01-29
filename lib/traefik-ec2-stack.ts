import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { Construct } from 'constructs';
import { NetworkConfig } from './config/network-config';
import { TraefikEc2 } from './constructs/traefik-ec2';

export interface TraefikEc2StackProps extends cdk.StackProps {
  networkConfig: NetworkConfig;
}

/**
 * Stack for Traefik on EC2 with public IP
 */
export class TraefikEc2Stack extends cdk.Stack {
  public readonly traefikSecurityGroup: ec2.SecurityGroup;

  constructor(scope: Construct, id: string, props: TraefikEc2StackProps) {
    super(scope, id, props);

    const traefik = new TraefikEc2(this, 'Traefik', {
      networkConfig: props.networkConfig,
    });

    this.traefikSecurityGroup = traefik.securityGroup;
  }
}
