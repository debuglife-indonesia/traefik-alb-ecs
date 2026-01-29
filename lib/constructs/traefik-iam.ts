import * as iam from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';

/**
 * Creates IAM policy statements required for Traefik ECS provider
 */
export function getTraefikEcsPolicy(): iam.PolicyStatement[] {
  return [
    new iam.PolicyStatement({
      sid: 'TraefikECSReadAccess',
      effect: iam.Effect.ALLOW,
      actions: [
        'ecs:ListClusters',
        'ecs:DescribeClusters',
        'ecs:ListTasks',
        'ecs:DescribeTasks',
        'ecs:DescribeContainerInstances',
        'ecs:DescribeTaskDefinition',
        'ec2:DescribeInstances',
      ],
      resources: ['*'],
    }),
  ];
}

/**
 * Creates an IAM role for EC2 instance with Traefik ECS permissions
 */
export class TraefikEc2Role extends Construct {
  public readonly role: iam.Role;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    this.role = new iam.Role(this, 'Role', {
      assumedBy: new iam.ServicePrincipal('ec2.amazonaws.com'),
      description: 'IAM role for Traefik EC2 instance with ECS read permissions',
    });

    // Add Traefik ECS policy
    getTraefikEcsPolicy().forEach((statement) => {
      this.role.addToPolicy(statement);
    });

    // Add SSM for optional management
    this.role.addManagedPolicy(
      iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonSSMManagedInstanceCore')
    );
  }
}

/**
 * Creates an IAM role for ECS task with Traefik ECS permissions
 */
export class TraefikEcsTaskRole extends Construct {
  public readonly taskRole: iam.Role;
  public readonly executionRole: iam.Role;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    // Task role - permissions for the running container
    this.taskRole = new iam.Role(this, 'TaskRole', {
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
      description: 'IAM task role for Traefik ECS service with ECS read permissions',
    });

    // Add Traefik ECS policy to task role
    getTraefikEcsPolicy().forEach((statement) => {
      this.taskRole.addToPolicy(statement);
    });

    // Execution role - permissions for ECS agent to pull images, write logs
    this.executionRole = new iam.Role(this, 'ExecutionRole', {
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
      description: 'IAM execution role for Traefik ECS service',
    });

    this.executionRole.addManagedPolicy(
      iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AmazonECSTaskExecutionRolePolicy')
    );
  }
}
