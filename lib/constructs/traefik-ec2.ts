import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { Construct } from 'constructs';
import { NetworkConfig } from '../config/network-config';
import { TraefikEc2Role } from './traefik-iam';

export interface TraefikEc2Props {
  /** Network configuration with existing VPC */
  networkConfig: NetworkConfig;
  /** Instance type for EC2 */
  instanceType?: ec2.InstanceType;
}

/**
 * Traefik on EC2 with public IP and ECS provider for service discovery
 */
export class TraefikEc2 extends Construct {
  public readonly instance: ec2.Instance;
  public readonly securityGroup: ec2.SecurityGroup;

  constructor(scope: Construct, id: string, props: TraefikEc2Props) {
    super(scope, id);

    const {
      networkConfig,
      instanceType = ec2.InstanceType.of(ec2.InstanceClass.T3, ec2.InstanceSize.SMALL),
    } = props;

    // Import existing VPC using lookup
    const vpc = ec2.Vpc.fromLookup(this, 'Vpc', {
      vpcId: networkConfig.vpcId,
    });

    // Security group for Traefik EC2
    this.securityGroup = new ec2.SecurityGroup(this, 'SecurityGroup', {
      vpc,
      description: 'Security group for Traefik EC2 instance',
      allowAllOutbound: true,
    });

    // Allow HTTP traffic from internet
    this.securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(80),
      'Allow HTTP traffic'
    );

    // Allow Dashboard traffic from internet
    this.securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(8080),
      'Allow Traefik Dashboard traffic'
    );

    // IAM role with ECS read permissions
    const traefikRole = new TraefikEc2Role(this, 'IamRole');

    // Traefik configuration
    const traefikConfig = this.generateTraefikConfig(networkConfig.region);

    // User data script to install and configure Traefik
    const userData = ec2.UserData.forLinux();
    userData.addCommands(
      '#!/bin/bash',
      'set -ex',
      '',
      '# Install Traefik',
      'curl -L https://github.com/traefik/traefik/releases/download/v3.0.0/traefik_v3.0.0_linux_amd64.tar.gz -o /tmp/traefik.tar.gz',
      'tar -xzf /tmp/traefik.tar.gz -C /usr/local/bin traefik',
      'chmod +x /usr/local/bin/traefik',
      '',
      '# Create Traefik config directory',
      'mkdir -p /etc/traefik',
      '',
      '# Write Traefik configuration',
      `cat > /etc/traefik/traefik.yml << 'EOF'`,
      traefikConfig,
      'EOF',
      '',
      '# Create systemd service',
      'cat > /etc/systemd/system/traefik.service << \'EOF\'',
      '[Unit]',
      'Description=Traefik Proxy',
      'After=network.target',
      '',
      '[Service]',
      'Type=simple',
      'ExecStart=/usr/local/bin/traefik --configFile=/etc/traefik/traefik.yml',
      'Restart=always',
      'RestartSec=5',
      '',
      '[Install]',
      'WantedBy=multi-user.target',
      'EOF',
      '',
      '# Start Traefik',
      'systemctl daemon-reload',
      'systemctl enable traefik',
      'systemctl start traefik'
    );

    // EC2 instance in public subnet
    this.instance = new ec2.Instance(this, 'Instance', {
      vpc,
      instanceType,
      machineImage: ec2.MachineImage.latestAmazonLinux2023(),
      securityGroup: this.securityGroup,
      vpcSubnets: {
        subnetType: ec2.SubnetType.PUBLIC,
      },
      role: traefikRole.role,
      userData,
      associatePublicIpAddress: true,
    });

    // Outputs
    new cdk.CfnOutput(this, 'PublicIp', {
      value: this.instance.instancePublicIp,
      description: 'Traefik EC2 Public IP',
    });

    new cdk.CfnOutput(this, 'DashboardUrl', {
      value: `http://${this.instance.instancePublicIp}:8080/dashboard/`,
      description: 'Traefik Dashboard URL',
    });
  }

  /**
   * Generate Traefik YAML configuration
   */
  private generateTraefikConfig(region: string): string {
    return `api:
  dashboard: true
  insecure: true

entryPoints:
  web:
    address: ":80"
  traefik:
    address: ":8080"

providers:
  ecs:
    autoDiscoverClusters: true
    region: ${region}
    exposedByDefault: false
    refreshSeconds: 15

log:
  level: INFO`;
  }
}
