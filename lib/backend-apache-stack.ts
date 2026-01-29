import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { NetworkConfig } from './config/network-config';
import { BackendEcs } from './constructs/backend-ecs';

export interface BackendApacheStackProps extends cdk.StackProps {
  networkConfig: NetworkConfig;
}

/**
 * Stack for Apache backend ECS cluster
 */
export class BackendApacheStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: BackendApacheStackProps) {
    super(scope, id, props);

    new BackendEcs(this, 'Apache', {
      networkConfig: props.networkConfig,
      clusterName: 'apache-cluster',
      serviceName: 'apache',
      image: 'httpd:2.4',
      containerPort: 80,
      traefikRule: 'PathPrefix(`/apache`)',
      desiredCount: 1,
    });
  }
}
