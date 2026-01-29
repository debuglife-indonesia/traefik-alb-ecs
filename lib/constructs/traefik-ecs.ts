import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import { Construct } from 'constructs';
import { NetworkConfig } from '../config/network-config';
import { TraefikEcsTaskRole } from './traefik-iam';

export interface TraefikEcsProps {
  /** Network configuration with existing VPC */
  networkConfig: NetworkConfig;
  /** CPU units for the task */
  cpu?: number;
  /** Memory in MiB for the task */
  memoryMiB?: number;
  /** Desired task count */
  desiredCount?: number;
}

/**
 * Traefik on ECS with ALB and ECS provider for service discovery
 */
export class TraefikEcs extends Construct {
  public readonly cluster: ecs.Cluster;
  public readonly service: ecs.FargateService;
  public readonly securityGroup: ec2.SecurityGroup;
  public readonly alb: elbv2.ApplicationLoadBalancer;

  constructor(scope: Construct, id: string, props: TraefikEcsProps) {
    super(scope, id);

    const {
      networkConfig,
      cpu = 512,
      memoryMiB = 1024,
      desiredCount = 1,
    } = props;

    // Import existing VPC using lookup
    const vpc = ec2.Vpc.fromLookup(this, 'Vpc', {
      vpcId: networkConfig.vpcId,
    });

    // ECS Cluster for Traefik
    this.cluster = new ecs.Cluster(this, 'Cluster', {
      vpc,
      clusterName: 'traefik-cluster',
    });

    // Security group for Traefik ECS tasks
    this.securityGroup = new ec2.SecurityGroup(this, 'TaskSecurityGroup', {
      vpc,
      description: 'Security group for Traefik ECS tasks',
      allowAllOutbound: true,
    });

    // ALB Security group
    const albSecurityGroup = new ec2.SecurityGroup(this, 'AlbSecurityGroup', {
      vpc,
      description: 'Security group for Traefik ALB',
      allowAllOutbound: true,
    });

    // Allow HTTP traffic to ALB
    albSecurityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(80),
      'Allow HTTP traffic'
    );

    // Allow Dashboard traffic to ALB
    albSecurityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(8080),
      'Allow Dashboard traffic'
    );

    // Allow ALB to reach Traefik tasks
    this.securityGroup.addIngressRule(
      albSecurityGroup,
      ec2.Port.tcp(80),
      'Allow traffic from ALB on port 80'
    );
    this.securityGroup.addIngressRule(
      albSecurityGroup,
      ec2.Port.tcp(8080),
      'Allow traffic from ALB on port 8080'
    );

    // IAM roles
    const iamRoles = new TraefikEcsTaskRole(this, 'IamRoles');

    // Task definition
    const taskDefinition = new ecs.FargateTaskDefinition(this, 'TaskDef', {
      cpu,
      memoryLimitMiB: memoryMiB,
      taskRole: iamRoles.taskRole,
      executionRole: iamRoles.executionRole,
    });

    // Traefik container with ECS provider configuration via command line
    const container = taskDefinition.addContainer('Traefik', {
      image: ecs.ContainerImage.fromRegistry('traefik:v3.0'),
      logging: ecs.LogDrivers.awsLogs({
        streamPrefix: 'traefik',
      }),
      command: [
        '--api.dashboard=true',
        '--api.insecure=true',
        '--ping=true',
        '--entrypoints.web.address=:80',
        '--entrypoints.traefik.address=:8080',
        '--providers.ecs.autoDiscoverClusters=true',
        `--providers.ecs.region=${networkConfig.region}`,
        '--providers.ecs.exposedByDefault=false',
        '--providers.ecs.refreshSeconds=15',
        '--log.level=INFO',
      ],
    });

    container.addPortMappings(
      { containerPort: 80, protocol: ecs.Protocol.TCP },
      { containerPort: 8080, protocol: ecs.Protocol.TCP }
    );

    // ALB in public subnets
    this.alb = new elbv2.ApplicationLoadBalancer(this, 'Alb', {
      vpc,
      internetFacing: true,
      securityGroup: albSecurityGroup,
      vpcSubnets: {
        subnetType: ec2.SubnetType.PUBLIC,
      },
    });

    // Fargate service in public subnets (for demo with default VPC)
    this.service = new ecs.FargateService(this, 'Service', {
      cluster: this.cluster,
      taskDefinition,
      desiredCount,
      assignPublicIp: true,
      vpcSubnets: {
        subnetType: ec2.SubnetType.PUBLIC,
      },
      securityGroups: [this.securityGroup],
    });

    // Target group for web traffic (port 80)
    const webTargetGroup = new elbv2.ApplicationTargetGroup(this, 'WebTargetGroup', {
      vpc,
      port: 80,
      protocol: elbv2.ApplicationProtocol.HTTP,
      targetType: elbv2.TargetType.IP,
      healthCheck: {
        path: '/ping',
        port: '8080',
        healthyHttpCodes: '200',
      },
    });

    this.service.attachToApplicationTargetGroup(webTargetGroup);

    // Target group for dashboard traffic (port 8080)
    const dashboardTargetGroup = new elbv2.ApplicationTargetGroup(this, 'DashboardTargetGroup', {
      vpc,
      port: 8080,
      protocol: elbv2.ApplicationProtocol.HTTP,
      targetType: elbv2.TargetType.IP,
      healthCheck: {
        path: '/ping',
        port: '8080',
        healthyHttpCodes: '200',
      },
    });

    this.service.attachToApplicationTargetGroup(dashboardTargetGroup);

    // HTTP listener for web traffic
    this.alb.addListener('HttpListener', {
      port: 80,
      defaultTargetGroups: [webTargetGroup],
    });

    // HTTP listener for dashboard
    this.alb.addListener('DashboardListener', {
      port: 8080,
      defaultTargetGroups: [dashboardTargetGroup],
    });

    // Outputs
    new cdk.CfnOutput(this, 'AlbDnsName', {
      value: this.alb.loadBalancerDnsName,
      description: 'Traefik ALB DNS Name',
    });

    new cdk.CfnOutput(this, 'DashboardUrl', {
      value: `http://${this.alb.loadBalancerDnsName}:8080/dashboard/`,
      description: 'Traefik Dashboard URL',
    });
  }
}
