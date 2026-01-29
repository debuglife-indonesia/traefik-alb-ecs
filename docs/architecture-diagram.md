# Traefik ECS CDK Architecture

Diagrams use Mermaid. View in GitHub, VS Code (Mermaid extension), or export to PNG with `npx @mermaid-js/mermaid-cli -i docs/architecture-diagram.md`.

To generate an AWS-style PNG via the **AWS Diagram MCP server** (`user-awslabs.aws-diagram-mcp-server`), ensure Graphviz is installed (`apt install graphviz` or `brew install graphviz`), then use the `generate_diagram` tool with Python diagrams code (see MCP INSTRUCTIONS.md).

## High-Level Architecture

```mermaid
flowchart LR
    subgraph internet [Internet]
        User[User]
    end

    subgraph option1 [Option 1: Traefik EC2]
        EC2[Traefik EC2\nPublic IP]
    end

    subgraph option2 [Option 2: Traefik ECS]
        ALB[ALB]
        TraefikECS[Traefik Fargate]
        ALB --> TraefikECS
    end

    subgraph backends [Backend ECS Clusters]
        subgraph apache [Apache Cluster]
            Apache[Apache httpd:2.4]
        end
        subgraph nginx [Nginx Cluster]
            Nginx[Nginx latest]
        end
    end

    User --> EC2
    User --> ALB
    EC2 -.->|ECS Provider| Apache
    EC2 -.->|ECS Provider| Nginx
    TraefikECS -.->|ECS Provider| Apache
    TraefikECS -.->|ECS Provider| Nginx
```

## CDK App Structure (Stacks)

```mermaid
flowchart TB
    subgraph app [CDK App]
        ApacheStack[BackendApacheStack]
        NginxStack[BackendNginxStack]
        TraefikEc2Stack[TraefikEc2Stack]
        TraefikEcsStack[TraefikEcsStack]
    end

    subgraph config [Shared Config]
        NetworkConfig[network-config.ts\nVPC ID, Region]
    end

    ApacheStack --> NetworkConfig
    NginxStack --> NetworkConfig
    TraefikEc2Stack --> NetworkConfig
    TraefikEcsStack --> NetworkConfig
```

## Stack to Construct Mapping

```mermaid
flowchart TB
    subgraph BackendApacheStack
        ApacheConstruct[BackendEcs construct]
        ApacheConstruct --> ApacheCluster[ECS Cluster: apache-cluster]
        ApacheConstruct --> ApacheService[Fargate Service: httpd:2.4]
        ApacheConstruct --> ApacheSG[Security Group]
    end

    subgraph BackendNginxStack
        NginxConstruct[BackendEcs construct]
        NginxConstruct --> NginxCluster[ECS Cluster: nginx-cluster]
        NginxConstruct --> NginxService[Fargate Service: nginx]
        NginxConstruct --> NginxSG[Security Group]
    end

    subgraph TraefikEc2Stack
        TraefikEc2Construct[TraefikEc2 construct]
        TraefikEc2Construct --> EC2Instance[EC2 Instance]
        TraefikEc2Construct --> TraefikEc2SG[Security Group]
        TraefikEc2Construct --> TraefikEc2Role[IAM Role + ECS Policy]
    end

    subgraph TraefikEcsStack
        TraefikEcsConstruct[TraefikEcs construct]
        TraefikEcsConstruct --> TraefikCluster[ECS Cluster: traefik-cluster]
        TraefikEcsConstruct --> TraefikALB[ALB]
        TraefikEcsConstruct --> TraefikService[Fargate Service: traefik:v3.0]
        TraefikEcsConstruct --> TraefikTaskRole[IAM Task Role + ECS Policy]
    end
```

## Data Flow (Traefik ECS Provider)

```mermaid
sequenceDiagram
    participant User
    participant Traefik as Traefik EC2 or ECS
    participant ECSAPI as AWS ECS API
    participant Apache as Apache ECS Task
    participant Nginx as Nginx ECS Task

    Traefik->>ECSAPI: ListClusters / DescribeTasks
    ECSAPI-->>Traefik: Task IPs + labels
    User->>Traefik: GET /apache/ or /nginx/
    Traefik->>Traefik: Match route from ECS labels
    Traefik->>Apache: Forward (or Nginx)
    Apache-->>Traefik: Response
    Traefik-->>User: Response
```

## File Layout

```
traefik-ecs/
├── bin/traefik-ecs.ts          # App entry, instantiates 4 stacks
├── lib/
│   ├── config/network-config.ts
│   ├── constructs/
│   │   ├── backend-ecs.ts      # Reusable backend (Apache/Nginx)
│   │   ├── traefik-ec2.ts      # Traefik on EC2
│   │   ├── traefik-ecs.ts      # Traefik on ECS + ALB
│   │   └── traefik-iam.ts      # ECS read policy + roles
│   ├── backend-apache-stack.ts
│   ├── backend-nginx-stack.ts
│   ├── traefik-ec2-stack.ts
│   └── traefik-ecs-stack.ts
└── docs/architecture-diagram.md
```
