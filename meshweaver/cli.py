"""
MeshWeaver CLI Launcher.
"""

import argparse
import asyncio
import sys
import time
from meshweaver.dashboard.cli import DashboardUI
from meshweaver.node import MeshNode


def sample_math_task(n: int = 1000) -> dict:
    """Sample compute task: matrix multiplication & prime summation."""
    import time
    start = time.time()
    total = sum(i * i for i in range(n * 100))
    return {
        "status": "COMPLETED",
        "prime_sum": total,
        "compute_time_sec": time.time() - start
    }


async def main_async():
    parser = argparse.ArgumentParser(description="MeshWeaver P2P Async Task Broker CLI")
    subparsers = parser.add_subparsers(dest="command", required=True)

    # Start command
    start_parser = subparsers.add_parser("start", help="Start a MeshWeaver peer node")
    start_parser.add_argument("--port", type=int, default=8000, help="UDP listening port")
    start_parser.add_argument("--tcp-port", type=int, default=None, help="TCP stream port")
    start_parser.add_argument("--bootstrap", type=str, default=None, help="Bootstrap seed IP:Port (e.g., 127.0.0.1:8000)")
    start_parser.add_argument("--dashboard", action="store_true", help="Launch live TUI dashboard")

    # Submit command
    submit_parser = subparsers.add_parser("submit", help="Submit a task to an existing node")
    submit_parser.add_argument("--node-port", type=int, default=8000, help="Node UDP port to connect to")
    submit_parser.add_argument("--iterations", type=int, default=5000, help="Task difficulty iteration count")

    # Audit command
    audit_parser = subparsers.add_parser("audit", help="Run 10-node local mesh simulation audit")

    args = parser.parse_args()

    if args.command == "start":
        node = MeshNode(port=args.port, tcp_port=args.tcp_port)
        await node.start()

        if args.bootstrap:
            parts = args.bootstrap.split(":")
            seed_ip = parts[0]
            seed_port = int(parts[1])
            await node.bootstrap(seed_ip, seed_port)

        print(f"MeshWeaver Node started on port {args.port}. Press Ctrl+C to exit.")
        if args.dashboard:
            dashboard = DashboardUI(node)
            try:
                await dashboard.run_live_loop()
            except KeyboardInterrupt:
                pass
        else:
            try:
                while True:
                    await asyncio.sleep(1)
            except KeyboardInterrupt:
                pass
        await node.stop()

    elif args.command == "submit":
        node = MeshNode(port=args.node_port + 500)
        await node.start()
        await node.bootstrap("127.0.0.1", args.node_port)

        print(f"Submitting compute workload to mesh via bootstrap 127.0.0.1:{args.node_port}...")
        result = await node.submit_task(sample_math_task, args.iterations)
        print("Task Execution Result:")
        print(result)
        await node.stop()

    elif args.command == "audit":
        import run_mesh_simulation
        await run_mesh_simulation.run_audit()


def main():
    try:
        asyncio.run(main_async())
    except KeyboardInterrupt:
        print("\nExiting MeshWeaver.")


if __name__ == "__main__":
    main()
