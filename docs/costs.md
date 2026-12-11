# What the demo stack costs

The stack runs on one `t4g.micro` server (the app and Postgres) behind
CloudFront, in `eu-north-1`, with no NAT gateway, load balancer or managed
database. The total is about **12 USD a month** with no traffic and about
12.3 USD in a demonstration month.

The estimating tool cannot price the server itself or its root disk, so its
total below is partial. Those two lines are added by hand from the AWS price
list (730 hours a month):

| Line                                                                 | Basis                   | USD/month |
| -------------------------------------------------------------------- | ----------------------- | --------: |
| Tool total (public IPv4, alarms, image registry, photos, CloudFront) | block below             |      4.02 |
| `t4g.micro` server                                                   | 0.0086 USD per hour     |      6.28 |
| 20 GB gp3 root disk                                                  | 0.0836 USD per GB-month |      1.67 |
| **Total**                                                            |                         | **11.97** |

Everything else (the Elastic IP association, the instance profile) is free.
Usage lines depend on the assumptions at the end of the block. A `t4g.small`
(2 GB) would add about 6.3 USD a month. Stopping the server between
demonstrations leaves about 2 USD a month (disk, registry, alarms).

<!-- tools-cost:start -->

## Monthly cost estimate

Provider aws, region eu-north-1, plan input, 35 resources. Prices dated 2026-12-10. Amounts are USD per month.

| Resource      | Item                                                 | Kind  | USD/month |
| ------------- | ---------------------------------------------------- | ----- | --------: |
| server        | public IPv4 address                                  | fixed |      3.65 |
| app           | image storage (1.5 GB)                               | usage |      0.15 |
| cpu-credits   | alarm                                                | fixed |      0.10 |
| server-status | alarm                                                | fixed |      0.10 |
| photos        | object storage (1 GB)                                | usage |      0.02 |
| main          | CloudFront 10 GB + 500k requests (free tier applied) | usage |      0.00 |
| photos        | CloudFront 10 GB + 500k requests (free tier applied) | usage |      0.00 |

- Fixed (determined by the stack): 3.85
- Usage (depends on the assumptions): 0.17
- PARTIAL total: 4.02 (not a valid estimate, some resources are not priced)

Not priced:

- no pricing rule, and not declared free (aws:iam/instanceProfile:InstanceProfile x1)
- no pricing rule, and not declared free (aws:ec2/instance:Instance x1)
- no pricing rule, and not declared free (aws:ec2/eipAssociation:EipAssociation x1)

### Assumptions

| Key                     | Value  |
| ----------------------- | ------ |
| hoursPerMonth           | 730    |
| natGB                   | 20     |
| albLcu                  | 1      |
| logIngestGBPerGroup     | 1      |
| ecrGB                   | 1.5    |
| s3GB                    | 1      |
| cloudfrontOutGB         | 10     |
| cloudfrontHttpsRequests | 500000 |
| cloudfrontFreeTier      | true   |
| oneOffTaskRunsPerMonth  | 30     |
| oneOffTaskMinutes       | 2      |
| dnsQueriesMillion       | 1      |
| secretApiRequests       | 1440   |
| declared                | {}     |
| runDefaultCpu           | 1      |
| runDefaultMemGiB        | 0.5    |
| runFreeTier             | true   |
| runActiveHours          | 60     |
| runRequestsMillion      | 0.1    |
| sqlDiskGB               | 10     |
| sqlBackupGB             | 5      |
| artifactGB              | 5      |
| kmsKeyVersions          | 1      |
| secretVersions          | 1      |
| gcsGB                   | 1      |
| logGB                   | 1      |

### Rerun

```
tools cost report preview.json --out docs/costs.md
```

<!-- tools-cost:end -->
