#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { networkConfig } from '../lib/config/network-config';
import { BackendApacheStack } from '../lib/backend-apache-stack';
import { BackendNginxStack } from '../lib/backend-nginx-stack';
import { TraefikEc2Stack } from '../lib/traefik-ec2-stack';
import { TraefikEcsStack } from '../lib/traefik-ecs-stack';

const app = new cdk.App();

const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: networkConfig.region,
};

// Backend stacks - Apache and Nginx ECS clusters
new BackendApacheStack(app, 'BackendApacheStack', {
  env,
  networkConfig,
});

new BackendNginxStack(app, 'BackendNginxStack', {
  env,
  networkConfig,
});

// Traefik EC2 Stack - Traefik on EC2 with public IP
new TraefikEc2Stack(app, 'TraefikEc2Stack', {
  env,
  networkConfig,
});

// Traefik ECS Stack - Traefik on ECS with ALB
new TraefikEcsStack(app, 'TraefikEcsStack', {
  env,
  networkConfig,
});

app.synth();
