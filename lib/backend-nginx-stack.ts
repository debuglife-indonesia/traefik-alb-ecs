import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { NetworkConfig } from './config/network-config';
import { BackendEcs } from './constructs/backend-ecs';

export interface BackendNginxStackProps extends cdk.StackProps {
  networkConfig: NetworkConfig;
}

/**
 * Stack for Nginx backend ECS cluster
 */
export class BackendNginxStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: BackendNginxStackProps) {
    super(scope, id, props);

    new BackendEcs(this, 'Nginx', {
      networkConfig: props.networkConfig,
      clusterName: 'nginx-cluster',
      serviceName: 'nginx',
      image: 'nginx:latest',
      containerPort: 80,
      traefikRule: 'PathPrefix(`/nginx`)',
      desiredCount: 1,
    });
  }
}
