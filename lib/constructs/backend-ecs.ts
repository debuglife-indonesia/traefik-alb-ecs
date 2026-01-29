import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import { Construct } from 'constructs';
import { NetworkConfig } from '../config/network-config';

export interface BackendEcsProps {
  /** Network configuration with existing VPC */
  networkConfig: NetworkConfig;
  /** Name of the ECS cluster */
  clusterName: string;
  /** Name of the service (used for Traefik routing) */
  serviceName: string;
  /** Docker image to use */
  image: string;
  /** Container port */
  containerPort: number;
  /** Traefik routing rule (e.g., PathPrefix(`/apache`)) */
  traefikRule: string;
  /** Desired task count */
  desiredCount?: number;
  /** CPU units for the task */
  cpu?: number;
  /** Memory in MiB for the task */
  memoryMiB?: number;
}

/**
 * Reusable construct for backend ECS services with Traefik labels
 */
export class BackendEcs extends Construct {
  public readonly cluster: ecs.Cluster;
  public readonly service: ecs.FargateService;
  public readonly securityGroup: ec2.SecurityGroup;

  constructor(scope: Construct, id: string, props: BackendEcsProps) {
    super(scope, id);

    const {
      networkConfig,
      clusterName,
      serviceName,
      image,
      containerPort,
      traefikRule,
      desiredCount = 1,
      cpu = 256,
      memoryMiB = 512,
    } = props;

    // Import existing VPC using lookup
    const vpc = ec2.Vpc.fromLookup(this, 'Vpc', {
      vpcId: networkConfig.vpcId,
    });

    // Create ECS Cluster
    this.cluster = new ecs.Cluster(this, 'Cluster', {
      vpc,
      clusterName,
    });

    // Security group for backend service
    this.securityGroup = new ec2.SecurityGroup(this, 'SecurityGroup', {
      vpc,
      description: `Security group for ${serviceName} backend service`,
      allowAllOutbound: true,
    });

    // Allow traffic from within VPC (for Traefik to reach this service)
    this.securityGroup.addIngressRule(
      ec2.Peer.ipv4(vpc.vpcCidrBlock),
      ec2.Port.tcp(containerPort),
      `Allow traffic from VPC on port ${containerPort}`
    );

    // Task definition with Traefik labels
    const taskDefinition = new ecs.FargateTaskDefinition(this, 'TaskDef', {
      cpu,
      memoryLimitMiB: memoryMiB,
    });

    // Container with Traefik discovery labels
    const container = taskDefinition.addContainer('Container', {
      image: ecs.ContainerImage.fromRegistry(image),
      logging: ecs.LogDrivers.awsLogs({
        streamPrefix: serviceName,
      }),
      dockerLabels: {
        'traefik.enable': 'true',
        [`traefik.http.routers.${serviceName}.rule`]: traefikRule,
        [`traefik.http.routers.${serviceName}.entrypoints`]: 'web',
        [`traefik.http.routers.${serviceName}.middlewares`]: `${serviceName}-stripprefix`,
        [`traefik.http.middlewares.${serviceName}-stripprefix.stripprefix.prefixes`]: `/${serviceName}`,
        [`traefik.http.services.${serviceName}.loadbalancer.server.port`]: containerPort.toString(),
      },
    });

    container.addPortMappings({
      containerPort,
      protocol: ecs.Protocol.TCP,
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

    // Output cluster name
    new cdk.CfnOutput(this, 'ClusterName', {
      value: this.cluster.clusterName,
      description: `ECS Cluster name for ${serviceName}`,
    });
  }

}
