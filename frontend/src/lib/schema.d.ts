/**
 * GENERATED FILE -- do not edit.
 *
 * The backend's OpenAPI document as TypeScript, written by
 * scripts/generate-types.mjs. Run `npm run types` after changing a
 * Pydantic model.
 *
 * Nothing in the application imports this directly. It exists so that
 * src/lib/types.conformance.ts can hold the hand-written types in
 * src/lib/types.ts up against it, and so a model that gains a field
 * stops the build instead of quietly leaving the UI behind.
 */

export interface paths {
    "/api/topology/projects": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Projects
         * @description Return a summary list of all saved projects.
         */
        get: operations["list_projects_api_topology_projects_get"];
        put?: never;
        /**
         * Create Project
         * @description Create a new empty project and return its full (empty) topology.
         */
        post: operations["create_project_api_topology_projects_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/topology/projects/{project_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Project
         * @description Load the full topology model for one project.
         */
        get: operations["get_project_api_topology_projects__project_id__get"];
        /**
         * Save Project
         * @description Save (overwrite) the full topology model of a project.
         */
        put: operations["save_project_api_topology_projects__project_id__put"];
        post?: never;
        /**
         * Delete Project
         * @description Delete a project and all of its data.
         */
        delete: operations["delete_project_api_topology_projects__project_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/topology/projects/{project_id}/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Export Project
         * @description The whole design as one JSON document, for keeping or moving.
         *
         *     The Project model verbatim: importing an export gives back what was
         *     exported, annotations and canvas positions included.
         */
        get: operations["export_project_api_topology_projects__project_id__export_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/topology/projects/import": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Import Project
         * @description Create a project from an exported document.
         *
         *     The imported project gets a NEW id: importing twice, or importing an
         *     export of a project that is still here, makes a copy rather than
         *     overwriting anything.
         *
         *     A document from the full edition is refused when it uses settings
         *     this edition does not have, and the refusal names them. Importing it
         *     without them would hand back a different network under the same
         *     name.
         */
        post: operations["import_project_api_topology_projects_import_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/validation/{project_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Validate Project
         * @description Run every check on the stored project and return the findings.
         *
         *     The stored project, not one sent with the request: the canvas saves
         *     first, so what is checked is what was saved.
         */
        post: operations["validate_project_api_validation__project_id__post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/hardware/naming": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Port Naming Tables
         * @description Port-name templates for every dialect.
         *
         *     The canvas lets a device be created and its dialect changed
         *     afterwards, and the ports have to be re-spelled when it is: a port
         *     called `GigabitEthernet0/1` on a Junos device is not a typo, it is a
         *     name that dialect does not have. All three dialects in one response
         *     because it is tiny and the caller needs whichever one the user picks
         *     next, not the current one.
         */
        get: operations["port_naming_tables_api_hardware_naming_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Health Check
         * @description Simple liveness endpoint used by the frontend to check API status.
         */
        get: operations["health_check_api_health_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /**
         * Annotation
         * @description Something the user drew on the canvas to explain the diagram: a
         *     coloured rectangle marking a zone, or a sticky note.
         *
         *     Diagram only: nothing reads it but the canvas.
         */
        Annotation: {
            /** Id */
            id: string;
            kind: components["schemas"]["AnnotationKind"];
            /**
             * X
             * @default 0
             */
            x: number;
            /**
             * Y
             * @default 0
             */
            y: number;
            /**
             * Width
             * @default 240
             */
            width: number;
            /**
             * Height
             * @default 160
             */
            height: number;
            /** Label */
            label?: string | null;
            /** Text */
            text?: string | null;
            /** Stroke */
            stroke?: string | null;
            /** Fill */
            fill?: string | null;
            /**
             * Fill Opacity
             * @default 0.15
             */
            fill_opacity: number;
        };
        /**
         * AnnotationKind
         * @description What an annotation is: a zone drawn behind the diagram, or a note.
         * @enum {string}
         */
        AnnotationKind: "shape" | "note";
        /**
         * Device
         * @description A network device placed on the canvas.
         */
        Device: {
            /** Id */
            id: string;
            /** Hostname */
            hostname: string;
            role: components["schemas"]["DeviceRole"];
            vendor: components["schemas"]["Vendor"];
            /** Description */
            description?: string | null;
            /**
             * Interfaces
             * @default []
             */
            interfaces: components["schemas"]["Interface"][];
            /**
             * In Service
             * @default true
             */
            in_service: boolean;
            /**
             * Loopbacks
             * @default []
             */
            loopbacks: components["schemas"]["LoopbackConfig"][];
            /** Default Route */
            default_route?: string | null;
            /** Default Route V6 */
            default_route_v6?: string | null;
            /**
             * Static Routes
             * @default []
             */
            static_routes: components["schemas"]["StaticRoute"][];
            /**
             * X
             * @default 0
             */
            x: number;
            /**
             * Y
             * @default 0
             */
            y: number;
        };
        /**
         * DeviceRole
         * @description Functional role of a device in the network.
         * @enum {string}
         */
        DeviceRole: "router" | "switch" | "l3_switch" | "firewall" | "server" | "endpoint";
        /** HTTPValidationError */
        HTTPValidationError: {
            /** Detail */
            detail?: components["schemas"]["ValidationError"][];
        };
        /**
         * Interface
         * @description A port on a device.
         */
        Interface: {
            /** Name */
            name: string;
            /** @default ge */
            port_type: components["schemas"]["PortType"];
            /** Description */
            description?: string | null;
            /** Ip Address */
            ip_address?: string | null;
            /** Ipv6 Address */
            ipv6_address?: string | null;
            /**
             * Enabled
             * @default true
             */
            enabled: boolean;
        };
        /**
         * Link
         * @description A cable between two device interfaces.
         */
        Link: {
            /** Id */
            id: string;
            /** Device A */
            device_a: string;
            /** Interface A */
            interface_a: string;
            /** Device B */
            device_b: string;
            /** Interface B */
            interface_b: string;
            /** @default straight_through */
            medium: components["schemas"]["LinkMedium"];
            /**
             * Waypoints
             * @default []
             */
            waypoints: components["schemas"]["Point"][];
        };
        /**
         * LinkMedium
         * @description The kind of cable a link is drawn with.
         * @enum {string}
         */
        LinkMedium: "straight_through" | "crossover" | "fiber" | "serial";
        /**
         * LoopbackConfig
         * @description An interface that is always up, because it is not attached to
         *     anything that can fail.
         *
         *     Kept beside the ports rather than among them: a loopback has no
         *     port type and takes no cable.
         */
        LoopbackConfig: {
            /**
             * Id
             * @default 0
             */
            id: number;
            /** Ip Address */
            ip_address?: string | null;
            /** Ipv6 Address */
            ipv6_address?: string | null;
            /** Description */
            description?: string | null;
        };
        /**
         * Point
         * @description A canvas coordinate.
         */
        Point: {
            /** X */
            x: number;
            /** Y */
            y: number;
        };
        /**
         * PortNaming
         * @description How one dialect spells the nth built-in port of each kind.
         */
        PortNaming: {
            vendor: components["schemas"]["Vendor"];
            /** Scheme */
            scheme: string;
            /** Description */
            description: string;
            /** Templates */
            templates: {
                [key: string]: string;
            };
        };
        /**
         * PortType
         * @description Physical port kind -- determines speed and which cable fits. Users
         *     can swap a port's type (a copper gigabit port for a 10G SFP+), which
         *     mirrors changing a module in a real chassis.
         * @enum {string}
         */
        PortType: "fe" | "ge" | "sfp" | "sfp_plus" | "qsfp" | "serial";
        /**
         * Project
         * @description Top-level container: one designed network.
         */
        Project: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            /** Description */
            description?: string | null;
            /**
             * Devices
             * @default []
             */
            devices: components["schemas"]["Device"][];
            /**
             * Links
             * @default []
             */
            links: components["schemas"]["Link"][];
            /**
             * Annotations
             * @default []
             */
            annotations: components["schemas"]["Annotation"][];
        };
        /**
         * ProjectCreate
         * @description Payload for creating a new (empty) project.
         */
        ProjectCreate: {
            /** Name */
            name: string;
            /** Description */
            description?: string | null;
        };
        /**
         * ProjectSummary
         * @description Lightweight project info for the project list page.
         */
        ProjectSummary: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            /** Description */
            description: string | null;
            /** Device Count */
            device_count: number;
            /** Updated At */
            updated_at: string;
        };
        /**
         * StaticRoute
         * @description One static route entry (destination prefix -> next hop).
         */
        StaticRoute: {
            /** Prefix */
            prefix: string;
            /** Next Hop */
            next_hop: string;
        };
        /** ValidationError */
        ValidationError: {
            /** Location */
            loc: (string | number)[];
            /** Message */
            msg: string;
            /** Error Type */
            type: string;
            /** Input */
            input?: unknown;
            /** Context */
            ctx?: Record<string, never>;
        };
        /**
         * Vendor
         * @description The dialect a device speaks.
         *
         *     Nothing is generated in this edition, so the dialect decides one
         *     thing only: how the device's ports are spelled. GigabitEthernet0/1
         *     on a Cisco, GigabitEthernet0/0/1 on a Huawei, ge-0/0/1 on a Juniper.
         * @enum {string}
         */
        Vendor: "cisco_ios" | "huawei_vrp" | "juniper_junos";
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    list_projects_api_topology_projects_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProjectSummary"][];
                };
            };
        };
    };
    create_project_api_topology_projects_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProjectCreate"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Project"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_project_api_topology_projects__project_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                project_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Project"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    save_project_api_topology_projects__project_id__put: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                project_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Project"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Project"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_project_api_topology_projects__project_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                project_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    export_project_api_topology_projects__project_id__export_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                project_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    import_project_api_topology_projects_import_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    [key: string]: unknown;
                };
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Project"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    validate_project_api_validation__project_id__post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                project_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    }[];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    port_naming_tables_api_hardware_naming_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PortNaming"][];
                };
            };
        };
    };
    health_check_api_health_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
        };
    };
}
