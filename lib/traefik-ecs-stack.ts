import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { Construct } from 'constructs';
import { NetworkConfig } from './config/network-config';
import { TraefikEcs } from './constructs/traefik-ecs';

export interface TraefikEcsStackProps extends cdk.StackProps {
  networkConfig: NetworkConfig;
}

/**
 * Stack for Traefik on ECS with ALB
 */
export class TraefikEcsStack extends cdk.Stack {
  public readonly traefikSecurityGroup: ec2.SecurityGroup;

  constructor(scope: Construct, id: string, props: TraefikEcsStackProps) {
    super(scope, id, props);

    const traefik = new TraefikEcs(this, 'Traefik', {
      networkConfig: props.networkConfig,
    });

    this.traefikSecurityGroup = traefik.securityGroup;
  }
}
