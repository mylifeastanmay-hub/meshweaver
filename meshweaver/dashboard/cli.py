"""
Live Terminal TUI Dashboard for MeshWeaver using Rich or Stdlib fallbacks.
"""

import asyncio
import os
import sys
import time
from typing import Optional
from meshweaver.node import MeshNode

try:
    from rich.console import Console
    from rich.layout import Layout
    from rich.live import Live
    from rich.panel import Panel
    from rich.table import Table
    from rich.text import Text
    HAS_RICH = True
except ImportError:
    HAS_RICH = False


class DashboardUI:
    """Renders real-time P2P mesh network state, gossip load map, and routing table topology."""

    def __init__(self, node: MeshNode):
        self.node = node

    def generate_rich_layout(self) -> Layout:
        status = self.node.get_mesh_status()
        layout = Layout()
        layout.split(
            Layout(name="header", size=3),
            Layout(name="body", ratio=1),
            Layout(name="footer", size=3)
        )
        layout["body"].split_row(
            Layout(name="topology", ratio=1),
            Layout(name="mesh_load", ratio=2)
        )

        # 1. Header Panel
        header_text = Text()
        header_text.append(" 🕸️ MeshWeaver Zero-Dependency P2P Task Broker ", style="bold cyan")
        header_text.append(f" | Node: {status['short_id']} ({status['ip']}:{status['port']})", style="bold yellow")
        header_panel = Panel(header_text, style="blue")
        layout["header"].update(header_panel)

        # 2. Topology Panel
        topo_table = Table(title="Routing Table & Contacts", show_header=True, header_style="bold magenta")
        topo_table.add_column("Property", style="dim")
        topo_table.add_column("Value", style="bold white")
        topo_table.add_row("Own Node ID", status['short_id'])
        topo_table.add_row("UDP Listening Port", str(status['port']))
        topo_table.add_row("TCP Stream Port", str(status['tcp_port']))
        topo_table.add_row("K-Buckets Active", str(status['routing_table']['buckets']))
        topo_table.add_row("Total Routing Contacts", str(status['routing_table']['total_contacts']))
        topo_table.add_row("Active Mesh Peers", str(status['active_mesh_peers']))

        layout["topology"].update(Panel(topo_table, border_style="cyan"))

        # 3. Mesh Load Table
        load_table = Table(title="Gossip Mesh Telemetry & Worker Loads", show_header=True, header_style="bold green")
        load_table.add_column("Node ID", style="bold yellow")
        load_table.add_column("Endpoint", style="white")
        load_table.add_column("CPU Load %", justify="right")
        load_table.add_column("Available RAM", justify="right")
        load_table.add_column("Last Heartbeat", justify="right")

        for peer in status.get("peer_list", []):
            is_self = peer["node_id"] == status["node_id"]
            nid_str = f"{peer['node_id'][:8]} (Self)" if is_self else peer["node_id"][:8]
            cpu_val = peer["cpu_load"]

            # Color code CPU load
            if cpu_val < 30.0:
                cpu_style = "bold green"
            elif cpu_val < 70.0:
                cpu_style = "bold yellow"
            else:
                cpu_style = "bold red"

            age = time.time() - peer.get("last_updated", time.time())
            load_table.add_row(
                nid_str,
                f"{peer['ip']}:{peer['port']}",
                f"[{cpu_style}]{cpu_val:.1f}%[/{cpu_style}]",
                f"{peer['ram_available_mb']:.0f} MB",
                f"{age:.1f}s ago"
            )

        layout["mesh_load"].update(Panel(load_table, border_style="green"))

        # 4. Footer
        footer_panel = Panel(Text("Press Ctrl+C to stop node | Automatic lowest-CPU task routing active", style="dim italic green"))
        layout["footer"].update(footer_panel)

        return layout

    async def run_live_loop(self, refresh_rate: float = 1.0):
        """Run interactive live terminal dashboard loop."""
        if HAS_RICH:
            console = Console()
            with Live(self.generate_rich_layout(), console=console, refresh_per_second=int(1/refresh_rate)) as live:
                while self.node._is_running:
                    live.update(self.generate_rich_layout())
                    await asyncio.sleep(refresh_rate)
        else:
            # Fallback plain terminal output
            while self.node._is_running:
                status = self.node.get_mesh_status()
                os.system('cls' if os.name == 'nt' else 'clear')
                print("=" * 60)
                print(f"MeshWeaver Node: {status['short_id']} ({status['ip']}:{status['port']})")
                print(f"Routing Contacts: {status['routing_table']['total_contacts']} | Active Mesh Peers: {status['active_mesh_peers']}")
                print("-" * 60)
                print(f"{'Node ID':<12} {'Endpoint':<20} {'CPU Load':<10} {'RAM Avail':<12}")
                print("-" * 60)
                for peer in status.get("peer_list", []):
                    nid = peer["node_id"][:8] + (" (Self)" if peer["node_id"] == status["node_id"] else "")
                    print(f"{nid:<12} {peer['ip']}:{peer['port']:<14} {peer['cpu_load']:<10.1f}% {peer['ram_available_mb']:<12.0f}MB")
                print("=" * 60)
                await asyncio.sleep(refresh_rate)
