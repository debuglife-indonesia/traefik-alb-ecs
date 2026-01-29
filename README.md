# Traefik ECS Demo

Demo CDK project showcasing Traefik as a reverse proxy with ECS service discovery.

## Architecture

This project creates:

1. **Backend Services** (2 separate ECS clusters):
   - Apache cluster with `httpd:2.4` container
   - Nginx cluster with `nginx:latest` container
   - Both configured with Traefik labels for automatic service discovery

2. **Traefik Reverse Proxy** (2 deployment options):
   - **EC2 Stack**: Traefik on EC2 instance with public IP
   - **ECS Stack**: Traefik on ECS Fargate with ALB

Traefik uses its native **ECS Provider** to discover backend services directly via AWS ECS API.

## Prerequisites

- AWS CLI configured with appropriate credentials
- Node.js 18+ and npm
- AWS CDK CLI (`npm install -g aws-cdk`)
- Existing VPC with public and private subnets

## Configuration

Update the network configuration in `lib/config/network-config.ts`:

```typescript
export const networkConfig: NetworkConfig = {
  vpcId: 'vpc-xxxxxxxx',    // Your existing VPC ID
  region: 'ap-southeast-1', // AWS region
};
```

The VPC must have:
- Public subnets (for ALB and EC2 with public IP)
- Private subnets with NAT Gateway (for ECS Fargate tasks)

## Deployment

```bash
# Install dependencies
npm install

# Bootstrap CDK (if not already done)
cdk bootstrap

# Deploy backend services first
cdk deploy BackendApacheStack BackendNginxStack

# Deploy Traefik EC2 (Option 1)
cdk deploy TraefikEc2Stack

# OR Deploy Traefik ECS with ALB (Option 2)
cdk deploy TraefikEcsStack
```

## Stacks

| Stack | Description |
|-------|-------------|
| `BackendApacheStack` | ECS cluster running Apache on port 80 |
| `BackendNginxStack` | ECS cluster running Nginx on port 80 |
| `TraefikEc2Stack` | Traefik on EC2 with public IP |
| `TraefikEcsStack` | Traefik on ECS Fargate with ALB |

## Traefik Routing

Backend services are configured with the following Traefik labels:

- **Apache**: `PathPrefix(\`/apache\`)` - Routes `/apache/*` to Apache service
- **Nginx**: `PathPrefix(\`/nginx\`)` - Routes `/nginx/*` to Nginx service

## Accessing Services

### Traefik EC2 Stack

After deployment, check the stack outputs for:
- **PublicIp**: EC2 public IP address
- **DashboardUrl**: `http://<public-ip>:8080/dashboard/`

Access services:
- Apache: `http://<public-ip>/apache`
- Nginx: `http://<public-ip>/nginx`
- Dashboard: `http://<public-ip>:8080/dashboard/`

### Traefik ECS Stack

After deployment, check the stack outputs for:
- **AlbDnsName**: ALB DNS name
- **DashboardUrl**: `http://<alb-dns>:8080/dashboard/`

Access services:
- Apache: `http://<alb-dns>/apache`
- Nginx: `http://<alb-dns>/nginx`
- Dashboard: `http://<alb-dns>:8080/dashboard/`

## Traefik ECS Provider

Traefik discovers ECS services using Docker labels on task definitions:

```
traefik.enable=true
traefik.http.routers.<service>.rule=PathPrefix(`/<path>`)
traefik.http.services.<service>.loadbalancer.server.port=<port>
```

Traefik requires the following IAM permissions to query ECS API:

- `ecs:ListClusters`
- `ecs:DescribeClusters`
- `ecs:ListTasks`
- `ecs:DescribeTasks`
- `ecs:DescribeContainerInstances`
- `ecs:DescribeTaskDefinition`
- `ec2:DescribeInstances`

## Cleanup

```bash
# Destroy all stacks
cdk destroy --all
```

## References

- [Traefik ECS Provider Documentation](https://doc.traefik.io/traefik/reference/install-configuration/providers/others/ecs/)
- [AWS CDK Documentation](https://docs.aws.amazon.com/cdk/v2/guide/home.html)
